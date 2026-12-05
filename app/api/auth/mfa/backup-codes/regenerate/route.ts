import {NextResponse} from 'next/server';
import {z} from 'zod';
import {validateAuthAndGetUser} from '@/lib/utils/changelog';
import {db} from '@/lib/db';
import {checkRateLimit} from '@/lib/utils/rate-limit';
import {createAuditLog} from '@/lib/utils/auditLog';
import {verifyPassword} from '@/lib/auth/password';
import {decryptSetting} from '@/lib/services/extensions/settings-encryption';
import {verifyTotpToken, generateBackupCodes, hashBackupCode} from '@/lib/auth/totp';

const regenerateSchema = z.object({
    password: z.string().optional(),
    code: z.string().optional(),
});

/**
 * @method POST
 * @description Invalidates the current user's backup codes and issues a fresh set. Requires the current password or a valid TOTP code as confirmation.
 */
export async function POST(request: Request) {
    try {
        const user = await validateAuthAndGetUser();

        const rateLimit = checkRateLimit(`mfa-backup-regen:${user.id}`, 5, 10 * 60 * 1000);
        if (!rateLimit.allowed) {
            return NextResponse.json({error: 'Too many attempts. Please try again later.'}, {status: 429});
        }

        if (!user.totpEnabledAt) {
            return NextResponse.json({error: 'MFA is not enabled'}, {status: 400});
        }

        const {password, code} = regenerateSchema.parse(await request.json());

        let confirmed = false;

        if (password) {
            confirmed = await verifyPassword(password, user.password);
        } else if (code && user.totpSecret) {
            confirmed = verifyTotpToken(decryptSetting(user.totpSecret), code);
        }

        if (!confirmed) {
            return NextResponse.json({error: 'Incorrect password or code'}, {status: 401});
        }

        const backupCodes = generateBackupCodes();
        const hashedCodes = await Promise.all(backupCodes.map(hashBackupCode));

        await db.$transaction([
            db.mfaBackupCode.deleteMany({where: {userId: user.id}}),
            db.mfaBackupCode.createMany({
                data: hashedCodes.map(codeHash => ({userId: user.id, codeHash})),
            }),
        ]);

        try {
            await createAuditLog('MFA_BACKUP_CODES_REGENERATED', user.id, user.id, {
                timestamp: new Date().toISOString(),
            });
        } catch (auditLogError) {
            console.error('Failed to create backup codes regenerated audit log:', auditLogError);
        }

        return NextResponse.json({success: true, backupCodes});
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({error: 'Validation failed', details: error.issues}, {status: 400});
        }

        console.error('Failed to regenerate backup codes:', error);
        return NextResponse.json({error: 'Failed to regenerate backup codes'}, {status: 500});
    }
}
