'use client';

import {useEffect, useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Separator} from '@/components/ui/separator';
import {toast} from '@/hooks/use-toast';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {AlertTriangle, Check, Download, KeyRound, Loader2, ShieldCheck, ShieldOff} from 'lucide-react';

interface MfaSectionProps {
    /** When true, renders without the enrollment-is-optional affordances - used by the mandatory /dashboard/mfa-setup page. */
    mandatory?: boolean;
    /** Renders the steady-state status view without its own Card/header chrome, for composing inside a shared parent section. */
    embedded?: boolean;
    onEnabled?: () => void;
}

type Step = 'loading' | 'status' | 'enroll-scan' | 'enroll-codes';

interface MfaStatus {
    enabled: boolean;
    backupCodesRemaining: number;
}

export function MfaSection({mandatory = false, embedded = false, onEnabled}: MfaSectionProps) {
    const [step, setStep] = useState<Step>('loading');
    const [status, setStatus] = useState<MfaStatus>({enabled: false, backupCodesRemaining: 0});

    const [qrDataUrl, setQrDataUrl] = useState('');
    const [manualKey, setManualKey] = useState('');
    const [verifyCode, setVerifyCode] = useState('');
    const [backupCodes, setBackupCodes] = useState<string[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [confirmAction, setConfirmAction] = useState<null | 'disable' | 'regenerate'>(null);
    const [confirmPassword, setConfirmPassword] = useState('');

    useEffect(() => {
        fetchStatus();
    }, []);

    const fetchStatus = async () => {
        try {
            const res = await fetch('/api/auth/mfa/status');
            if (!res.ok) throw new Error();
            const data = await res.json();
            setStatus({enabled: data.enabled, backupCodesRemaining: data.backupCodesRemaining});
            setStep('status');
        } catch {
            toast({title: 'Error', description: 'Failed to load MFA status', variant: 'destructive'});
            setStep('status');
        }
    };

    const startEnrollment = async () => {
        setIsSubmitting(true);
        try {
            const res = await fetch('/api/auth/mfa/totp/setup', {method: 'POST'});
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to start setup');
            setQrDataUrl(data.qrDataUrl);
            setManualKey(data.manualKey);
            setStep('enroll-scan');
        } catch (error) {
            toast({title: 'Error', description: error instanceof Error ? error.message : 'Failed to start setup', variant: 'destructive'});
        } finally {
            setIsSubmitting(false);
        }
    };

    const confirmEnrollment = async () => {
        setIsSubmitting(true);
        try {
            const res = await fetch('/api/auth/mfa/totp/enable', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({code: verifyCode}),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Invalid code');
            setBackupCodes(data.backupCodes);
            setStep('enroll-codes');
            setVerifyCode('');
        } catch (error) {
            toast({title: 'Error', description: error instanceof Error ? error.message : 'Invalid code', variant: 'destructive'});
        } finally {
            setIsSubmitting(false);
        }
    };

    const finishEnrollment = () => {
        setStatus({enabled: true, backupCodesRemaining: backupCodes.length});
        setStep('status');
        toast({title: 'MFA enabled', description: 'Your account now requires an authenticator code to sign in.'});
        onEnabled?.();
    };

    const downloadBackupCodes = () => {
        const blob = new Blob([`Changerawr backup codes\n\n${backupCodes.join('\n')}\n\nEach code can be used once.`], {type: 'text/plain'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'changerawr-backup-codes.txt';
        a.click();
        URL.revokeObjectURL(url);
    };

    const runConfirmAction = async () => {
        if (!confirmAction) return;
        setIsSubmitting(true);
        try {
            const endpoint = confirmAction === 'disable'
                ? '/api/auth/mfa/totp/disable'
                : '/api/auth/mfa/backup-codes/regenerate';

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({password: confirmPassword}),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Action failed');

            if (confirmAction === 'disable') {
                setStatus({enabled: false, backupCodesRemaining: 0});
                toast({title: 'MFA disabled'});
            } else {
                setBackupCodes(data.backupCodes);
                setStep('enroll-codes');
                toast({title: 'Backup codes regenerated', description: 'Your old codes no longer work.'});
            }
        } catch (error) {
            toast({title: 'Error', description: error instanceof Error ? error.message : 'Action failed', variant: 'destructive'});
        } finally {
            setIsSubmitting(false);
            setConfirmAction(null);
            setConfirmPassword('');
        }
    };

    if (step === 'loading') {
        return (
            <Card>
                <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        );
    }

    if (step === 'enroll-scan') {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>Set up authenticator app</CardTitle>
                    <CardDescription>Scan this QR code with Google Authenticator, 1Password, or any TOTP app</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {qrDataUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={qrDataUrl} alt="MFA QR code" className="h-48 w-48 rounded-lg border bg-white p-2" />
                    )}
                    <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Can&apos;t scan? Enter this key manually</Label>
                        <Input readOnly value={manualKey} className="font-mono text-xs" />
                    </div>
                    <Separator />
                    <div className="space-y-1">
                        <Label htmlFor="verify-code">Enter the 6-digit code from your app</Label>
                        <Input
                            id="verify-code"
                            value={verifyCode}
                            onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            placeholder="000000"
                            className="font-mono text-lg tracking-widest"
                            maxLength={6}
                        />
                    </div>
                    <div className="flex justify-end gap-2">
                        {!mandatory && (
                            <Button variant="ghost" onClick={() => setStep('status')} disabled={isSubmitting}>Cancel</Button>
                        )}
                        <Button onClick={confirmEnrollment} disabled={verifyCode.length !== 6 || isSubmitting}>
                            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                            Verify &amp; enable
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    if (step === 'enroll-codes') {
        return (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-600" /> Save your backup codes</CardTitle>
                    <CardDescription>
                        Each code can be used once to sign in if you lose access to your authenticator app. Store them somewhere safe - they won&apos;t be shown again.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-4 font-mono text-sm">
                        {backupCodes.map(code => <div key={code}>{code}</div>)}
                    </div>
                    <div className="flex justify-between">
                        <Button variant="outline" onClick={downloadBackupCodes}>
                            <Download className="h-4 w-4 mr-2" /> Download codes
                        </Button>
                        <Button onClick={finishEnrollment}>
                            <Check className="h-4 w-4 mr-2" /> I&apos;ve saved these
                        </Button>
                    </div>
                </CardContent>
            </Card>
        );
    }

    // step === 'status'
    return (
        <>
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div className="space-y-1">
                            <CardTitle className="flex items-center gap-2">
                                <ShieldCheck className="h-5 w-5 text-primary" />
                                Authenticator App
                            </CardTitle>
                            <CardDescription>
                                Require a code from an authenticator app when signing in
                            </CardDescription>
                        </div>
                        {status.enabled && (
                            <Badge variant="secondary" className="gap-1">
                                <Check className="h-3 w-3" /> Enabled
                            </Badge>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {mandatory && (
                        <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/20 p-4">
                            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500 mt-0.5" />
                            <p className="text-sm text-amber-800 dark:text-amber-400">
                                Your administrator requires MFA on this account. Set it up to continue.
                            </p>
                        </div>
                    )}

                    {!status.enabled ? (
                        <Button onClick={startEnrollment} disabled={isSubmitting}>
                            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                            Enable MFA
                        </Button>
                    ) : (
                        <div className="space-y-3">
                            <p className="text-sm text-muted-foreground">
                                <KeyRound className="h-4 w-4 inline mr-1.5 -mt-0.5" />
                                {status.backupCodesRemaining} backup code{status.backupCodesRemaining === 1 ? '' : 's'} remaining
                            </p>
                            <div className="flex gap-2">
                                <Button variant="outline" size="sm" onClick={() => setConfirmAction('regenerate')}>
                                    Regenerate backup codes
                                </Button>
                                <Button variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={() => setConfirmAction('disable')}>
                                    <ShieldOff className="h-4 w-4 mr-1.5" /> Disable MFA
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            <AlertDialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirmAction === 'disable' ? 'Disable MFA' : 'Regenerate backup codes'}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirmAction === 'disable'
                                ? 'This removes the authenticator requirement from your account. Confirm with your password.'
                                : 'Your existing backup codes will stop working. Confirm with your password.'}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-2">
                        <Label htmlFor="confirm-password">Password</Label>
                        <Input
                            id="confirm-password"
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={isSubmitting}>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={runConfirmAction}
                            disabled={isSubmitting || !confirmPassword}
                            className={confirmAction === 'disable' ? 'bg-destructive hover:bg-destructive/90' : ''}
                        >
                            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                            Confirm
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
