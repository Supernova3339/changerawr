import {NextResponse} from 'next/server';
import {z} from 'zod';
import {validateAuthAndGetUser} from '@/lib/utils/changelog';
import {db} from '@/lib/db';
import {checkRateLimit} from '@/lib/utils/rate-limit';
import {createAuditLog} from '@/lib/utils/auditLog';
import {decryptSetting} from '@/lib/services/extensions/settings-encryption';
import {verifyTotpToken, generateBackupCodes, hashBackupCode} from '@/lib/auth/totp';

const enableSchema = z.object({
    code: z.string().min(6).max(6),
});

/**
 * @method POST
 * @description Verifies the submitted code against the pending TOTP secret, activates MFA, and returns one-time backup codes.
 */
export async function POST(request: Request) {
    try {
        const user = await validateAuthAndGetUser();

        const rateLimit = checkRateLimit(`mfa-enable:${user.id}`, 5, 10 * 60 * 1000);
        if (!rateLimit.allowed) {
            return NextResponse.json({error: 'Too many attempts. Please try again later.'}, {status: 429});
        }

        const {code} = enableSchema.parse(await request.json());

        if (!user.totpSecret) {
            return NextResponse.json({error: 'No pending MFA setup found. Start setup again.'}, {status: 400});
        }

        const secret = decryptSetting(user.totpSecret);

        if (!verifyTotpToken(secret, code)) {
            return NextResponse.json({error: 'Invalid code'}, {status: 401});
        }

        const backupCodes = generateBackupCodes();
        const hashedCodes = await Promise.all(backupCodes.map(hashBackupCode));

        await db.$transaction([
            db.user.update({
                where: {id: user.id},
                data: {totpEnabledAt: new Date()},
            }),
            db.mfaBackupCode.deleteMany({where: {userId: user.id}}),
            db.mfaBackupCode.createMany({
                data: hashedCodes.map(codeHash => ({userId: user.id, codeHash})),
            }),
        ]);

        try {
            await createAuditLog('MFA_ENABLED', user.id, user.id, {
                timestamp: new Date().toISOString(),
            });
        } catch (auditLogError) {
            console.error('Failed to create MFA enabled audit log:', auditLogError);
        }

        return NextResponse.json({success: true, backupCodes});
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({error: 'Validation failed', details: error.issues}, {status: 400});
        }

        console.error('Failed to enable TOTP:', error);
        return NextResponse.json({error: 'Failed to enable MFA'}, {status: 500});
    }
}
