import {NextResponse} from 'next/server';
import {z} from 'zod';
import {validateAuthAndGetUser} from '@/lib/utils/changelog';
import {db} from '@/lib/db';
import {checkRateLimit} from '@/lib/utils/rate-limit';
import {createAuditLog} from '@/lib/utils/auditLog';
import {verifyPassword} from '@/lib/auth/password';
import {decryptSetting} from '@/lib/services/extensions/settings-encryption';
import {verifyTotpToken} from '@/lib/auth/totp';

const disableSchema = z.object({
    password: z.string().optional(),
    code: z.string().optional(),
});

/**
 * @method POST
 * @description Disables MFA for the current user. Requires the current password or a valid TOTP code as confirmation.
 */
export async function POST(request: Request) {
    try {
        const user = await validateAuthAndGetUser();

        const rateLimit = checkRateLimit(`mfa-disable:${user.id}`, 5, 10 * 60 * 1000);
        if (!rateLimit.allowed) {
            return NextResponse.json({error: 'Too many attempts. Please try again later.'}, {status: 429});
        }

        const {password, code} = disableSchema.parse(await request.json());

        if (!user.totpEnabledAt) {
            return NextResponse.json({error: 'MFA is not enabled'}, {status: 400});
        }

        let confirmed = false;

        if (password) {
            confirmed = await verifyPassword(password, user.password);
        } else if (code && user.totpSecret) {
            confirmed = verifyTotpToken(decryptSetting(user.totpSecret), code);
        }

        if (!confirmed) {
            return NextResponse.json({error: 'Incorrect password or code'}, {status: 401});
        }

        await db.$transaction([
            db.user.update({
                where: {id: user.id},
                data: {totpSecret: null, totpEnabledAt: null},
            }),
            db.mfaBackupCode.deleteMany({where: {userId: user.id}}),
        ]);

        try {
            await createAuditLog('MFA_DISABLED', user.id, user.id, {
                timestamp: new Date().toISOString(),
            });
        } catch (auditLogError) {
            console.error('Failed to create MFA disabled audit log:', auditLogError);
        }

        return NextResponse.json({success: true});
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({error: 'Validation failed', details: error.issues}, {status: 400});
        }

        console.error('Failed to disable TOTP:', error);
        return NextResponse.json({error: 'Failed to disable MFA'}, {status: 500});
    }
}
