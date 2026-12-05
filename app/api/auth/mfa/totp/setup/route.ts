import {NextResponse} from 'next/server';
import {validateAuthAndGetUser} from '@/lib/utils/changelog';
import {db} from '@/lib/db';
import {checkRateLimit} from '@/lib/utils/rate-limit';
import {encryptSetting} from '@/lib/services/extensions/settings-encryption';
import {generateTotpSecret, getTotpEnrollmentData} from '@/lib/auth/totp';

/**
 * @method POST
 * @description Generates a new pending TOTP secret for the current user and returns QR/manual enrollment data. Does not enable MFA until /enable confirms a code.
 */
export async function POST() {
    try {
        const user = await validateAuthAndGetUser();

        const rateLimit = checkRateLimit(`mfa-setup:${user.id}`, 5, 10 * 60 * 1000);
        if (!rateLimit.allowed) {
            return NextResponse.json({error: 'Too many attempts. Please try again later.'}, {status: 429});
        }

        if (user.totpEnabledAt) {
            return NextResponse.json({error: 'MFA is already enabled. Disable it first to re-enroll.'}, {status: 400});
        }

        const secret = generateTotpSecret();

        await db.user.update({
            where: {id: user.id},
            data: {totpSecret: encryptSetting(secret)},
        });

        const {qrDataUrl} = await getTotpEnrollmentData(secret, user.email);

        return NextResponse.json({qrDataUrl, manualKey: secret});
    } catch (error) {
        console.error('Failed to start TOTP setup:', error);
        return NextResponse.json({error: 'Failed to start MFA setup'}, {status: 500});
    }
}
