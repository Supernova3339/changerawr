'use client';

import {ShieldCheck} from 'lucide-react';
import {AuthMethodsSection} from '@/components/settings/auth-methods-section';

export default function MfaSetupPage() {
    return (
        <div className="container max-w-lg px-4 py-12 mx-auto">
            <div className="text-center mb-6">
                <ShieldCheck className="h-10 w-10 text-primary mx-auto mb-3" />
                <h1 className="text-xl font-semibold tracking-tight">Set up two-factor authentication</h1>
                <p className="text-sm text-muted-foreground mt-1">
                    This is required before you can continue
                </p>
            </div>
            <AuthMethodsSection mandatory onSatisfied={() => { window.location.href = '/dashboard'; }} />
        </div>
    );
}
