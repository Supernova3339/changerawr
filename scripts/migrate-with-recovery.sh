#!/bin/bash
# Migration script with automatic P3009 error recovery
# Handles failed migrations gracefully without manual intervention

set -e

# Two separate retry budgets, because the two recovery actions have very
# different risk profiles:
#
# - "Blind" retries (P3009 -> --rolled-back) have no evidence that rolling
#   back and retrying will actually help - if the migration keeps failing,
#   repeating this forever just masks a real problem. Kept tight.
# - "Self-heal" retries (--applied because the DDL already exists) are each
#   backed by concrete evidence from Postgres that a specific migration's
#   object already exists, and each one permanently advances a *different*
#   migration past its drifted state in Prisma's ledger. A database that
#   drifted out of sync across many migrations in a row (e.g. an older
#   manual restore, or a partial deploy) needs one of these per migration,
#   so this budget is much larger.
MAX_BLIND_RETRIES=3
MAX_SELFHEAL_RETRIES=25
blind_retry_count=0
selfheal_retry_count=0

# Tracks, per migration, the last recovery action we took during this script
# run (not persisted across container restarts - that's covered by Prisma's
# own _prisma_migrations table). This stops us from flip-flopping between
# --rolled-back and --applied on the same migration within a single run,
# which would otherwise burn through the retry budgets without making
# progress.
STATE_DIR="$(mktemp -d)"
trap 'rm -rf "$STATE_DIR"' EXIT

get_last_action() {
    local safe_name
    safe_name=$(echo "$1" | tr -c 'a-zA-Z0-9_' '_')
    cat "$STATE_DIR/$safe_name" 2>/dev/null || true
}

set_last_action() {
    local safe_name
    safe_name=$(echo "$1" | tr -c 'a-zA-Z0-9_' '_')
    echo "$2" > "$STATE_DIR/$safe_name"
}

# Extract the migration name from a P3009 error message. Handles both the
# `` `name` `` backtick-quoted form and the bare timestamp_name form.
extract_migration_name() {
    local output="$1"
    local name

    # Priority 1: timestamp_name format (most reliable)
    name=$(echo "$output" | grep -E -o "[0-9]{8,}_[A-Za-z0-9_]+" | head -1)

    if [ -z "$name" ]; then
        # Priority 2: content between backticks
        name=$(echo "$output" | sed -n 's/.*`\([^`]*\)`.*/\1/p' | head -1)
    fi

    if [ -z "$name" ]; then
        # Priority 3: anything that looks like a migration directory name
        name=$(echo "$output" | grep -E -o "[0-9]{14}_[^ ]*" | head -1)
    fi

    echo "$name"
}

# Extract the migration name from a P3018 "migration failed to apply" error.
# Unlike a plain Postgres "already exists" error (which never names the
# migration, only the table/column/constraint), Prisma's own P3018 wrapper
# always prints a dedicated "Migration name: X" line - this is the
# authoritative source when present, and works regardless of how many
# migrations in a row have drifted out of sync with the ledger.
extract_migration_name_from_p3018() {
    echo "$1" | grep -oE "Migration name:[[:space:]]*[A-Za-z0-9_]+" | sed -E 's/Migration name:[[:space:]]*//' | head -1
}

run_migrations() {
    echo "🦖 Attempting database migrations (blind retries: $blind_retry_count/$MAX_BLIND_RETRIES, self-heal: $selfheal_retry_count/$MAX_SELFHEAL_RETRIES)..."

    if OUTPUT=$(npx prisma migrate deploy 2>&1); then
        echo "$OUTPUT"
        echo "✅ Migrations completed successfully"
        return 0
    fi

    echo "$OUTPUT"

    # Word-boundary match: a plain substring check would also fire on
    # something like "P30091" in unrelated log text and misclassify a totally
    # different failure as P3009, triggering a blind resolve of whatever
    # migration happens to be latest on disk.
    if echo "$OUTPUT" | grep -qE "(^|[^0-9A-Za-z])P3009([^0-9A-Za-z]|$)"; then
        echo "⚠️  P3009 error detected: Migration in failed/rolled-back state"

        if [ "$blind_retry_count" -ge "$MAX_BLIND_RETRIES" ]; then
            echo "❌ Already attempted $MAX_BLIND_RETRIES blind rollback(s) without resolving this - stopping"
            echo "   This needs manual investigation: npx prisma migrate resolve --help"
            return 2
        fi

        MIGRATION_NAME=$(extract_migration_name "$OUTPUT")

        if [ -z "$MIGRATION_NAME" ]; then
            echo "❌ Could not extract migration name from error, attempting generic cleanup..."
            MIGRATIONS_DIR="prisma/schema/migrations"
            if [ -d "$MIGRATIONS_DIR" ]; then
                MIGRATION_NAME=$(ls -t "$MIGRATIONS_DIR" | grep -E "^[0-9]+" | head -1)
            fi
        fi

        if [ -z "$MIGRATION_NAME" ]; then
            echo "❌ Could not determine which migration is failing"
            return 2
        fi

        if [ "$(get_last_action "$MIGRATION_NAME")" = "applied" ]; then
            echo "❌ Migration '$MIGRATION_NAME' was already marked --applied this run and is still reporting P3009"
            echo "   This migration needs manual investigation: npx prisma migrate resolve --help"
            return 2
        fi

        echo "🔧 Auto-resolving migration '$MIGRATION_NAME' as rolled-back..."
        npx prisma migrate resolve --rolled-back "$MIGRATION_NAME" || true
        set_last_action "$MIGRATION_NAME" "rolled-back"
        echo "$MIGRATION_NAME" > "$STATE_DIR/.last_rolled_back"
        blind_retry_count=$((blind_retry_count + 1))
        echo "✅ Migration marked as rolled-back, retrying..."
        return 1
    fi

    # Not P3009. Prisma's P3018 wrapper names the exact migration that failed
    # to apply ("Migration name: X") - use that directly when present. This
    # covers a database that has drifted ahead of its _prisma_migrations
    # ledger across several migrations in a row (an older restore, a partial
    # deploy, manual schema changes, etc): each one gets diagnosed by name
    # from its own error, not just whichever migration we happened to roll
    # back most recently. Fall back to that most-recently-rolled-back name
    # only if Prisma didn't name one (a bare Postgres error with no P3018
    # wrapper never names the migration, only the table/column/constraint).
    if echo "$OUTPUT" | grep -qiE "already exists|duplicate (column|key|table|object|constraint)"; then
        MIGRATION_NAME=$(extract_migration_name_from_p3018 "$OUTPUT")

        if [ -z "$MIGRATION_NAME" ]; then
            MIGRATION_NAME=$(cat "$STATE_DIR/.last_rolled_back" 2>/dev/null || true)
        fi

        if [ -n "$MIGRATION_NAME" ] && [ "$(get_last_action "$MIGRATION_NAME")" != "applied" ]; then
            if [ "$selfheal_retry_count" -ge "$MAX_SELFHEAL_RETRIES" ]; then
                echo "❌ Already self-healed $MAX_SELFHEAL_RETRIES migration(s) this run - stopping to avoid masking a real problem"
                echo "   This needs manual investigation: npx prisma migrate resolve --help"
                return 2
            fi

            echo "⚠️  Migration '$MIGRATION_NAME' appears to have partially applied already (object already exists)"
            echo "🔧 Marking '$MIGRATION_NAME' as --applied instead of re-running its SQL..."
            npx prisma migrate resolve --applied "$MIGRATION_NAME" || true
            set_last_action "$MIGRATION_NAME" "applied"
            selfheal_retry_count=$((selfheal_retry_count + 1))
            echo "✅ Migration marked as applied, retrying..."
            return 1
        fi
    fi

    echo "❌ Migration failed with an unrecoverable error"
    return 2
}

# Main retry loop. Bounded by the two counters inside run_migrations, not by
# a single shared attempt count - a long chain of drifted migrations each
# needs its own self-heal pass, and that shouldn't eat into the tight budget
# reserved for genuinely-uncertain blind rollback retries.
while true; do
    if run_migrations; then
        exit 0
    else
        EXIT_CODE=$?

        if [ "$EXIT_CODE" -eq 2 ]; then
            echo "❌ Fatal migration error, cannot continue"
            exit 1
        fi

        echo "🔄 Retrying migration..."
        sleep 2
    fi
done
