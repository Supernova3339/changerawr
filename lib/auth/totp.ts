import {generateSecret, generateURI, generateSync, verifySync} from 'otplib';
import QRCode from 'qrcode';
import crypto from 'crypto';
import {hash, compare} from 'bcryptjs';

const ISSUER = 'Changerawr';

/** Generates a new Base32-encoded TOTP secret. */
export function generateTotpSecret(): string {
    return generateSecret();
}

/** Builds the otpauth:// URI and a scannable QR code data URL for enrollment. */
export async function getTotpEnrollmentData(secret: string, email: string): Promise<{ uri: string; qrDataUrl: string }> {
    const uri = generateURI({issuer: ISSUER, label: email, secret});
    const qrDataUrl = await QRCode.toDataURL(uri);
    return {uri, qrDataUrl};
}

/** Verifies a 6-digit TOTP code against a secret, allowing 1 step of clock drift either way. */
export function verifyTotpToken(secret: string, token: string): boolean {
    if (!/^\d{6}$/.test(token)) {
        return false;
    }
    return verifySync({secret, token, strategy: 'totp', epochTolerance: [1, 1]}).valid;
}

const BACKUP_CODE_LENGTH = 10;

/** Generates a set of random, human-typeable backup codes (e.g. "A1B2-C3D4-E5"). */
export function generateBackupCodes(count = 10): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
        const raw = crypto.randomBytes(BACKUP_CODE_LENGTH).toString('hex').toUpperCase().slice(0, BACKUP_CODE_LENGTH);
        codes.push(`${raw.slice(0, 5)}-${raw.slice(5, 10)}`);
    }
    return codes;
}

export function hashBackupCode(code: string): Promise<string> {
    return hash(normalizeBackupCode(code), 12);
}

export function verifyBackupCode(code: string, codeHash: string): Promise<boolean> {
    return compare(normalizeBackupCode(code), codeHash);
}

function normalizeBackupCode(code: string): string {
    return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}
