'use client';

import {AlertTriangle, ShieldCheck} from 'lucide-react';
import {PasskeysSection} from './passkeys-section';
import {MfaSection} from './mfa-section';

interface AuthMethodsSectionProps {
    /** When true, used by the mandatory /dashboard/mfa-setup page - no optional affordances, just the two ways to satisfy the requirement. */
    mandatory?: boolean;
    /** Called once either method is set up. */
    onSatisfied?: () => void;
}

/**
 * Passkeys and an authenticator app are both forms of strong/multi-factor
 * authentication - a passkey is backed by a hardware or platform
 * authenticator that itself requires a biometric or device PIN, the same
 * guarantee TOTP adds on top of a password. They're presented as two
 * side-by-side, equivalent options rather than nested under one another
 * (their natural content sizes don't match - a passkey list and a single
 * "enable" button - so forcing one inside the other just looks lopsided).
 * Either one satisfies an admin-required MFA policy (lib/auth/mfa-policy.ts).
 */
export function AuthMethodsSection({mandatory = false, onSatisfied}: AuthMethodsSectionProps) {
    return (
        <div className="space-y-4">
            <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary"/>
                <h2 className="text-lg font-semibold">Two-Factor Authentication</h2>
            </div>
            <p className="text-sm text-muted-foreground -mt-2">
                A passkey or an authenticator app both count as a second factor - add either one for stronger
                sign-in security.
            </p>

            {mandatory && (
                <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 p-4">
                    <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500 mt-0.5"/>
                    <p className="text-sm text-amber-800 dark:text-amber-400">
                        Your administrator requires this on your account. Add a passkey or an authenticator app to
                        continue.
                    </p>
                </div>
            )}

            <div className="grid lg:grid-cols-2 gap-4 items-start">
                <PasskeysSection onAdded={onSatisfied}/>
                <MfaSection mandatory={mandatory} onEnabled={onSatisfied}/>
            </div>
        </div>
    );
}
