// app/api/auth/login/second-factor/route.ts
import {NextResponse} from 'next/server'
import {db} from '@/lib/db'
import {generateTokens} from '@/lib/auth/tokens'
import {z} from 'zod'
import {shouldUseSecureCookies} from '@/lib/utils/cookies'
import {checkRateLimit} from '@/lib/utils/rate-limit'
import {createAuditLog} from '@/lib/utils/auditLog'
import {decryptSetting} from '@/lib/services/extensions/settings-encryption'
import {verifyTotpToken, verifyBackupCode} from '@/lib/auth/totp'
import {isMfaRequiredForRole} from '@/lib/auth/mfa-policy'

const secondFactorSchema = z.object({
    sessionToken: z.string(),
    code: z.string().min(6),
})

export async function POST(request: Request) {
    try {
        const body = await request.json()
        const {sessionToken, code} = secondFactorSchema.parse(body)

        // The session token itself is the rate-limit key (not IP) - this is a
        // post-first-factor verification step, so the attacker already has a
        // valid password/passkey and is specifically brute-forcing a 6-digit
        // TOTP code or an 8-character backup code against one pending session.
        const rateLimit = checkRateLimit(`mfa-verify:${sessionToken}`, 5, 5 * 60 * 1000)
        if (!rateLimit.allowed) {
            return NextResponse.json(
                {error: 'Too many attempts. Please request a new login.'},
                {status: 429}
            )
        }

        const session = await db.twoFactorSession.findUnique({
            where: {id: sessionToken},
            include: {user: true}
        })

        if (!session || session.expiresAt < new Date()) {
            return NextResponse.json(
                {error: 'Invalid or expired session'},
                {status: 401}
            )
        }

        const user = session.user

        let verified = false

        if (user.totpSecret && /^\d{6}$/.test(code)) {
            const secret = decryptSetting(user.totpSecret)
            verified = verifyTotpToken(secret, code)
        }

        if (!verified) {
            // Try as a backup code instead
            const backupCodes = await db.mfaBackupCode.findMany({
                where: {userId: user.id, usedAt: null}
            })

            for (const backupCode of backupCodes) {
                if (await verifyBackupCode(code, backupCode.codeHash)) {
                    await db.mfaBackupCode.update({
                        where: {id: backupCode.id},
                        data: {usedAt: new Date()}
                    })
                    verified = true
                    break
                }
            }
        }

        if (!verified) {
            try {
                await createAuditLog('MFA_VERIFY_FAILURE', user.id, user.id, {
                    timestamp: new Date().toISOString()
                })
            } catch (auditLogError) {
                console.error('Failed to create MFA verify failure audit log:', auditLogError)
            }

            return NextResponse.json(
                {error: 'Invalid code'},
                {status: 401}
            )
        }

        // Consume the session (single use)
        await db.twoFactorSession.delete({
            where: {id: sessionToken}
        })

        await db.user.update({
            where: {id: user.id},
            data: {lastLoginAt: new Date()}
        })

        try {
            await createAuditLog('LOGIN_SUCCESS', user.id, user.id, {
                email: user.email,
                role: user.role,
                mfaVerified: true,
                timestamp: new Date().toISOString()
            })
        } catch (auditLogError) {
            console.error('Failed to create login success audit log:', auditLogError)
        }

        const tokens = await generateTokens(user.id)

        const response = {
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                totpEnabled: true,
                mfaRequired: await isMfaRequiredForRole(user.role),
                mfaSatisfied: true, // just verified TOTP
            },
            ...tokens,
        }

        const nextResponse = NextResponse.json(response)

        const useSecure = shouldUseSecureCookies(request)

        nextResponse.cookies.set('accessToken', tokens.accessToken, {
            httpOnly: true,
            secure: useSecure,
            sameSite: 'lax',
            maxAge: 15 * 60,
            path: '/'
        })

        nextResponse.cookies.set('refreshToken', tokens.refreshToken, {
            httpOnly: true,
            secure: useSecure,
            sameSite: 'lax',
            maxAge: 7 * 24 * 60 * 60,
            path: '/'
        })

        return nextResponse
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                {error: 'Validation failed', details: error.issues},
                {status: 400}
            )
        }

        console.error('Second factor verification error:', error)
        return NextResponse.json(
            {error: 'Second factor verification failed'},
            {status: 500}
        )
    }
}
