import {db} from '@/lib/db';
import type {Role} from '@prisma/client';

/** Whether the admin-configured MFA policy applies to a user of this role. */
export async function isMfaRequiredForRole(role: Role): Promise<boolean> {
    const config = await db.systemConfig.findFirst({where: {id: 1}, select: {requireMfa: true}});
    const requireMfa = config?.requireMfa ?? 'OFF';
    return requireMfa === 'ALL' || (requireMfa === 'ADMINS_ONLY' && role === 'ADMIN');
}

/**
 * Whether this user already has a form of strong authentication set up.
 * A registered passkey counts as much as TOTP here: WebAuthn credentials are
 * backed by a hardware/platform authenticator that itself requires a
 * biometric or device PIN to use, which is the same "something you have +
 * something you are/know" guarantee TOTP is meant to add on top of a
 * password. Someone with a passkey shouldn't be forced into enrolling TOTP
 * too just to satisfy an admin's "require MFA" policy.
 */
export async function hasStrongAuth(userId: string, totpEnabledAt: Date | null): Promise<boolean> {
    if (totpEnabledAt) return true;
    const passkeyCount = await db.passkey.count({where: {userId}});
    return passkeyCount > 0;
}
