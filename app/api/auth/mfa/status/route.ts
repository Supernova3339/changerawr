import {NextResponse} from 'next/server';
import {validateAuthAndGetUser} from '@/lib/utils/changelog';
import {db} from '@/lib/db';

/**
 * @method GET
 * @description Returns the current user's MFA status and remaining unused backup code count.
 */
export async function GET() {
    try {
        const user = await validateAuthAndGetUser();

        const backupCodesRemaining = user.totpEnabledAt
            ? await db.mfaBackupCode.count({where: {userId: user.id, usedAt: null}})
            : 0;

        return NextResponse.json({
            enabled: !!user.totpEnabledAt,
            enabledAt: user.totpEnabledAt,
            backupCodesRemaining,
        });
    } catch (error) {
        console.error('Failed to fetch MFA status:', error);
        return NextResponse.json({error: 'Failed to fetch MFA status'}, {status: 500});
    }
}
