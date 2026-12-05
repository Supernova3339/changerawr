#!/bin/bash
# Post-migration schema verification.
#
# migrate-with-recovery.sh's self-heal only reconciles Prisma's bookkeeping
# (_prisma_migrations) with what the database reports already existing - it
# never inspects whether the live schema actually matches what prisma/schema
# describes. A database that drifted structurally (a column with the wrong
# type, a stale default, a migration whose non-DDL side effects never ran)
# can walk away from that recovery with every migration marked "applied" and
# still be wrong in ways the retry loop has no way to see.
#
# This is the complementary check: compare the live database directly
# against prisma/schema (the actual source of truth for the intended final
# state), independent of migration history entirely. `prisma migrate diff`
# is read-only - it never writes to the database - so this is always safe
# to run, including when it blocks this script.
#
# Exit codes (deliberately mirror run_migrations' convention elsewhere):
#   0 - verified clean, or verification itself couldn't run (skipped, not a
#       reason to fail a deploy whose migrations already succeeded)
#   1 - drift found and FAIL_ON_SCHEMA_DRIFT=1 was set

set -e

DRIFT_FILE="${DRIFT_FILE:-/tmp/changerawr-schema-drift.sql}"
rm -f "$DRIFT_FILE"

if [ -z "$DATABASE_URL" ]; then
    echo "⚠️  DATABASE_URL not set, skipping schema verification"
    exit 0
fi

echo "🔍 Verifying live database schema matches prisma/schema..."

set +e
npx prisma migrate diff \
    --from-url "$DATABASE_URL" \
    --to-schema-datamodel prisma/schema \
    --script \
    --exit-code > /tmp/changerawr-schema-diff.raw 2>/tmp/changerawr-schema-verify.err
DIFF_EXIT=$?
set -e

# Strip prisma's own CLI noise (e.g. "Loaded Prisma config from ...") so the
# saved file is executable SQL on its own, not just a human-readable log.
DIFF_SCRIPT=$(grep -v '^Loaded Prisma config from' /tmp/changerawr-schema-diff.raw || true)

case "$DIFF_EXIT" in
    0)
        echo "✅ Schema verified: live database matches prisma/schema exactly"
        exit 0
        ;;
    2)
        echo "$DIFF_SCRIPT" > "$DRIFT_FILE"
        echo "⚠️  SCHEMA DRIFT DETECTED: the live database does not fully match prisma/schema,"
        echo "   even though all migrations report as applied. This usually means a migration's"
        echo "   DDL was reconciled by name (self-heal) without its exact effect matching, or a"
        echo "   later schema change was never captured in a migration at all."
        echo ""
        echo "   Suggested fix (review before running - this is NOT applied automatically):"
        echo "$DIFF_SCRIPT" | sed 's/^/   /'
        echo ""
        echo "   Full script saved to: $DRIFT_FILE"
        echo "   Re-check anytime with:"
        echo "   npx prisma migrate diff --from-url \$DATABASE_URL --to-schema-datamodel prisma/schema --script"

        if [ "$FAIL_ON_SCHEMA_DRIFT" = "1" ]; then
            echo "❌ FAIL_ON_SCHEMA_DRIFT=1 is set - blocking startup until this is resolved"
            exit 1
        fi

        echo "ℹ️  Continuing startup (set FAIL_ON_SCHEMA_DRIFT=1 to block deploys on drift instead)"
        exit 0
        ;;
    *)
        echo "⚠️  Could not verify schema (migrate diff exited $DIFF_EXIT) - skipping, not blocking deploy"
        cat /tmp/changerawr-schema-verify.err 2>/dev/null || true
        exit 0
        ;;
esac
