// app/dashboard/admin/system/email/page.tsx
'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useAuth } from '@/context/auth'
import { useToast } from '@/hooks/use-toast'
import { useRouter } from 'next/navigation'
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card'
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
    AlertTriangle,
    ArrowLeft,
    Eye,
    EyeOff,
    Loader2,
    Send,
} from 'lucide-react'
import {
    Alert,
    AlertDescription,
} from '@/components/ui/alert'

// Define the schema for system email configuration
const systemEmailSchema = z.object({
    enablePasswordReset: z.boolean(),
    smtpHost: z.string().min(1, 'SMTP host is required'),
    smtpPort: z.coerce.number().int().min(1).max(65535),
    smtpUser: z.string().default(''),
    smtpPassword: z.string().default(''),
    smtpSecure: z.boolean().default(true),
    systemEmail: z.string().email('Invalid email address'),
    testEmail: z.string().email('Invalid email address').optional().default(''),
});

type SystemEmailConfig = z.infer<typeof systemEmailSchema>;

export default function SystemEmailConfigPage() {
    const { user } = useAuth();
    const { toast } = useToast();
    const router = useRouter();
    const [isTesting, setIsTesting] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [testState, setTestState] = useState<'idle' | 'success' | 'error'>('idle');
    const [testError, setTestError] = useState('');
    const [isLoading, setIsLoading] = useState(true);

    // Initialize form
    const form = useForm({
        resolver: zodResolver(systemEmailSchema),
        defaultValues: {
            enablePasswordReset: false,
            smtpHost: '',
            smtpPort: 587,
            smtpUser: '',
            smtpPassword: '',
            smtpSecure: true,
            systemEmail: '',
            testEmail: user?.email || '',
        },
    });

    // Fetch current configuration
    useEffect(() => {
        const fetchConfig = async () => {
            if (!user || user.role !== 'ADMIN') {
                setIsLoading(false);
                return;
            }

            setIsLoading(true);

            try {
                const response = await fetch('/api/admin/config/system-email');
                if (!response.ok) {
                    throw new Error('Failed to fetch system email configuration');
                }

                const data = await response.json();

                // Update form with fetched data
                form.reset({
                    enablePasswordReset: data.enablePasswordReset || false,
                    smtpHost: data.smtpHost || '',
                    smtpPort: data.smtpPort || 587,
                    smtpUser: data.smtpUser || '',
                    smtpPassword: '', // Don't fill password from API
                    smtpSecure: data.smtpSecure ?? true,
                    systemEmail: data.systemEmail || '',
                    testEmail: user?.email || '',
                });

            } catch (error) {
                toast({
                    title: 'Error',
                    description: error instanceof Error ? error.message : 'Failed to load configuration',
                    variant: 'destructive',
                });
            } finally {
                setIsLoading(false);
            }
        };

        fetchConfig();
    }, [user, form, toast]);

    // Toggle password visibility
    const togglePasswordVisibility = () => {
        setShowPassword(!showPassword);
    };

    // Test email configuration
    const handleTestEmail = async () => {
        try {
            setIsTesting(true);
            setTestState('idle');
            setTestError('');

            // Validate form
            const isValid = await form.trigger(['smtpHost', 'smtpPort', 'systemEmail', 'testEmail']);
            if (!isValid) {
                setIsTesting(false);
                return;
            }

            const values = form.getValues();

            // Send test email
            const response = await fetch('/api/admin/config/system-email', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    ...values,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                setTestState('error');
                setTestError(data.error || data.message || 'Failed to send test email');
                toast({
                    title: 'Test failed',
                    description: data.error || data.message || 'Failed to send test email',
                    variant: 'destructive',
                });
            } else {
                setTestState('success');
                toast({
                    title: 'Test successful',
                    description: 'Test email sent successfully',
                });
            }
        } catch (error) {
            setTestState('error');
            setTestError(error instanceof Error ? error.message : 'Unknown error');
            toast({
                title: 'Test failed',
                description: error instanceof Error ? error.message : 'Failed to send test email',
                variant: 'destructive',
            });
        } finally {
            setIsTesting(false);
        }
    };

    // Save configuration
    const onSubmit = async (data: SystemEmailConfig) => {
        try {
            setIsSaving(true);

            const response = await fetch('/api/admin/config/system-email', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(data),
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to update system email configuration');
            }

            toast({
                title: 'Configuration updated',
                description: 'System email configuration has been updated successfully',
            });
        } catch (error) {
            toast({
                title: 'Update failed',
                description: error instanceof Error ? error.message : 'Failed to update configuration',
                variant: 'destructive',
            });
        } finally {
            setIsSaving(false);
        }
    };

    // Access control
    if (!user || user.role !== 'ADMIN') {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <Card className="w-full max-w-md">
                    <CardHeader>
                        <CardTitle className="text-destructive flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5" />
                            Access Denied
                        </CardTitle>
                        <CardDescription>
                            You do not have permission to access system email configuration.
                        </CardDescription>
                    </CardHeader>
                </Card>
            </div>
        );
    }

    // Show loading state
    if (isLoading) {
        return (
            <div className="container max-w-4xl px-4 md:px-6 py-8 flex items-center justify-center">
                <div className="text-center">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4 text-muted-foreground" />
                    <p className="text-muted-foreground">Loading configuration...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="container max-w-3xl px-4 md:px-6 py-6 space-y-5">
            {/* Header */}
            <div className="flex items-center gap-3">
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => router.push('/dashboard/admin/system')}
                >
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                    <h1 className="text-xl font-semibold tracking-tight">System Email</h1>
                    <p className="text-sm text-muted-foreground">SMTP settings for password reset and other system emails</p>
                </div>
            </div>

            <Card>
                <CardContent className="pt-6">
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                            {/* Toggles row */}
                            <div className="grid sm:grid-cols-2 gap-3">
                                <FormField
                                    control={form.control}
                                    name="enablePasswordReset"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-row items-center justify-between rounded-md border px-3 py-2.5 space-y-0">
                                            <FormLabel className="text-sm font-normal cursor-pointer">
                                                Enable password reset
                                            </FormLabel>
                                            <FormControl>
                                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                                            </FormControl>
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="smtpSecure"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-row items-center justify-between rounded-md border px-3 py-2.5 space-y-0">
                                            <FormLabel className="text-sm font-normal cursor-pointer">
                                                Use SSL/TLS
                                            </FormLabel>
                                            <FormControl>
                                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                                            </FormControl>
                                        </FormItem>
                                    )}
                                />
                            </div>

                            {/* SMTP Server */}
                            <div className="grid sm:grid-cols-[2fr_1fr] gap-3">
                                <FormField
                                    control={form.control}
                                    name="smtpHost"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>SMTP host</FormLabel>
                                            <FormControl>
                                                <Input placeholder="smtp.example.com" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={form.control}
                                    name="smtpPort"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Port</FormLabel>
                                            <FormControl>
                                                <Input
                                                    type="number"
                                                    placeholder="587"
                                                    {...field}
                                                    value={field.value as number | string | undefined ?? ''}
                                                />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>

                            <div className="grid sm:grid-cols-2 gap-3">
                                <FormField
                                    control={form.control}
                                    name="smtpUser"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Username</FormLabel>
                                            <FormControl>
                                                <Input placeholder="Optional" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={form.control}
                                    name="smtpPassword"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Password</FormLabel>
                                            <div className="relative">
                                                <FormControl>
                                                    <Input
                                                        type={showPassword ? 'text' : 'password'}
                                                        placeholder={field.value ? '••••••••' : 'Unchanged'}
                                                        {...field}
                                                        className="pr-9"
                                                    />
                                                </FormControl>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    className="absolute right-0 top-0 h-full px-2.5 hover:bg-transparent"
                                                    onClick={togglePasswordVisibility}
                                                >
                                                    {showPassword ? (
                                                        <EyeOff className="h-4 w-4 text-muted-foreground" />
                                                    ) : (
                                                        <Eye className="h-4 w-4 text-muted-foreground" />
                                                    )}
                                                </Button>
                                            </div>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>

                            <FormField
                                control={form.control}
                                name="systemEmail"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>From address</FormLabel>
                                        <FormControl>
                                            <Input placeholder="system@yourdomain.com" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            {/* Test row */}
                            <div className="flex items-end gap-2 pt-1">
                                <FormField
                                    control={form.control}
                                    name="testEmail"
                                    render={({ field }) => (
                                        <FormItem className="flex-1 space-y-1">
                                            <FormLabel className="text-xs text-muted-foreground font-normal">Send a test to</FormLabel>
                                            <FormControl>
                                                <Input placeholder="test@example.com" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <Button type="button" variant="outline" onClick={handleTestEmail} disabled={isTesting}>
                                    {isTesting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                    <span className="ml-2">Send test</span>
                                </Button>
                            </div>

                            {testState === 'success' && (
                                <Alert variant="success" className="bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-900/50 py-2.5">
                                    <AlertDescription className="text-green-700 dark:text-green-500">
                                        Test email sent - check the inbox.
                                    </AlertDescription>
                                </Alert>
                            )}
                            {testState === 'error' && (
                                <Alert variant="destructive" className="py-2.5">
                                    <AlertTriangle className="h-4 w-4" />
                                    <AlertDescription>
                                        {testError || 'Failed to send the test email.'}
                                    </AlertDescription>
                                </Alert>
                            )}

                            <div className="flex items-center justify-between pt-2 border-t">
                                <p className="text-xs text-muted-foreground">
                                    Password reset requires a working configuration - test before enabling it.
                                </p>
                                <Button type="submit" disabled={isSaving || !form.formState.isDirty}>
                                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                                    {isSaving ? 'Saving...' : 'Save'}
                                </Button>
                            </div>
                        </form>
                    </Form>
                </CardContent>
            </Card>

            <p className="text-xs text-muted-foreground">
                Need help?{' '}
                <a href="https://nodemailer.com/smtp/" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">
                    Nodemailer SMTP docs
                </a>
                {' · '}
                <a href="https://support.google.com/mail/answer/7126229" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">
                    Gmail SMTP settings
                </a>
            </p>
        </div>
    );
}