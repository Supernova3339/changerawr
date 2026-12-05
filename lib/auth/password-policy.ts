import {db} from '@/lib/db';

export interface PasswordPolicy {
    minLength: number;
    requireUppercase: boolean;
    requireLowercase: boolean;
    requireNumber: boolean;
    requireSymbol: boolean;
}

const DEFAULT_POLICY: PasswordPolicy = {
    minLength: 8,
    requireUppercase: false,
    requireLowercase: false,
    requireNumber: false,
    requireSymbol: false,
};

export async function getPasswordPolicy(): Promise<PasswordPolicy> {
    const config = await db.systemConfig.findFirst({
        where: {id: 1},
        select: {
            passwordMinLength: true,
            passwordRequireUppercase: true,
            passwordRequireLowercase: true,
            passwordRequireNumber: true,
            passwordRequireSymbol: true,
        },
    });

    if (!config) {
        return DEFAULT_POLICY;
    }

    return {
        minLength: config.passwordMinLength,
        requireUppercase: config.passwordRequireUppercase,
        requireLowercase: config.passwordRequireLowercase,
        requireNumber: config.passwordRequireNumber,
        requireSymbol: config.passwordRequireSymbol,
    };
}

export function validatePassword(password: string, policy: PasswordPolicy): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (password.length < policy.minLength) {
        errors.push(`Must be at least ${policy.minLength} characters long`);
    }
    if (policy.requireUppercase && !/[A-Z]/.test(password)) {
        errors.push('Must contain an uppercase letter');
    }
    if (policy.requireLowercase && !/[a-z]/.test(password)) {
        errors.push('Must contain a lowercase letter');
    }
    if (policy.requireNumber && !/[0-9]/.test(password)) {
        errors.push('Must contain a number');
    }
    if (policy.requireSymbol && !/[^A-Za-z0-9]/.test(password)) {
        errors.push('Must contain a symbol');
    }

    return {valid: errors.length === 0, errors};
}
