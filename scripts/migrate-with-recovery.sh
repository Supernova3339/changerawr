#!/bin/bash
# Migration script with automatic P3009 error recovery
# Handles failed migrations gracefully without manual intervention

set -e

MAX_RETRIES=3
RETRY_COUNT=0

# Tracks, per migration, the last recovery action we took during this script
# run (not persisted across container restarts - that's covered by Prisma's
# own _prisma_migrations table). This stops us from flip-flopping between
# --rolled-back and --applied on the same migration within a single run,
# which would otherwise burn through MAX_RETRIES without making progress.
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

# Extract the migration name from a prisma error message. Handles both the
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

run_migrations() {
    echo "🦖 Attempting database migrations (attempt $((RETRY_COUNT + 1))/$MAX_RETRIES)..."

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
        echo "✅ Migration marked as rolled-back, retrying..."
        return 1
    fi

    # Not P3009. A plain "already exists" error from postgres never mentions
    # the migration's name - it only names the table/column/constraint - so
    # it can't be parsed out of $OUTPUT. Instead, check whether the migration
    # we most recently rolled back in THIS run is the one now failing: if the
    # previous attempt rolled it back and we're immediately hitting a
    # duplicate-object error, its DDL had already partially applied before it
    # originally failed, so re-running that SQL from scratch can never
    # succeed. Resolving it as --rolled-back in that case just sets up the
    # same failure again on the next container restart (P3009 -> rolled-back
    # -> already exists -> fatal exit -> restart -> P3009 ...), which is
    # indistinguishable from the original "loops forever" bug. Mark it
    # --applied instead so Prisma considers it done and moves on.
    if echo "$OUTPUT" | grep -qiE "already exists|duplicate (column|key|table|object|constraint)"; then
        MIGRATION_NAME=$(cat "$STATE_DIR/.last_rolled_back" 2>/dev/null || true)

        if [ -n "$MIGRATION_NAME" ] && [ "$(get_last_action "$MIGRATION_NAME")" = "rolled-back" ]; then
            echo "⚠️  Migration '$MIGRATION_NAME' appears to have partially applied already (object already exists)"
            echo "🔧 Marking '$MIGRATION_NAME' as --applied instead of re-running its SQL..."
            npx prisma migrate resolve --applied "$MIGRATION_NAME" || true
            set_last_action "$MIGRATION_NAME" "applied"
            echo "✅ Migration marked as applied, retrying..."
            return 1
        fi
    fi

    echo "❌ Migration failed with an unrecoverable error"
    return 2
}

# Main retry loop
while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if run_migrations; then
        # Success
        exit 0
    else
        EXIT_CODE=$?

        if [ $EXIT_CODE -eq 2 ]; then
            # Fatal error, don't retry
            echo "❌ Fatal migration error, cannot continue"
            exit 1
        fi

        # Recoverable error, increment retry count and continue
        RETRY_COUNT=$((RETRY_COUNT + 1))

        if [ $RETRY_COUNT -lt $MAX_RETRIES ]; then
            echo "🔄 Retrying migration (attempt $((RETRY_COUNT + 1))/$MAX_RETRIES)..."
            sleep 2
        fi
    fi
done

# Max retries reached
echo "❌ Migration failed after $MAX_RETRIES attempts"
exit 1
