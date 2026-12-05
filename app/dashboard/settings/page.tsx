'use client'

import React, {useState, useEffect} from 'react';
import {useAuth} from '@/context/auth';
import {useRouter} from 'next/navigation';
import {useThemeWithLoading} from '@/components/theme-provider';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {useToast} from '@/hooks/use-toast';
import {Loader2, Moon, Sun, Save, Bell, Lock, Globe, Check} from 'lucide-react';
import {motion, AnimatePresence} from 'framer-motion';
import {useMediaQuery} from '@/hooks/use-media-query';
import {Switch} from '@/components/ui/switch';
import {Separator} from '@/components/ui/separator';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {AuthMethodsSection} from "@/components/settings/auth-methods-section";
import ConnectedSsoProviders from '@/components/settings/connected-sso-section';
import {SpellcheckerSettingsLink} from '@/components/settings/spellchecker-settings-link';
import {SearchableSelect} from '@/components/ui/searchable-select';
import {getTimezonesByRegion} from '@/lib/constants/timezones';

interface FormState {
    name: string;
    enableNotifications: boolean;
    timezone: string | null;
}

interface TimezoneConfig {
    allowUserTimezone: boolean;
    timezone: string;
    source: 'user' | 'system';
}

interface OAuthProvider {
    id: string;
    name: string;
    enabled: boolean;
    isDefault: boolean;
}

interface OAuthConnection {
    id: string;
    providerId: string;
    provider: OAuthProvider;
    providerUserId: string;
    expiresAt: string | null;
    createdAt: string;
    updatedAt: string;
}

interface SAMLProvider {
    id: string;
    name: string;
    enabled: boolean;
    isDefault: boolean;
}

interface SAMLConnection {
    id: string;
    providerId: string;
    provider: SAMLProvider;
    nameId: string;
    createdAt: string;
    updatedAt: string;
}

interface SsoData {
    connections: OAuthConnection[];
    allProviders: OAuthProvider[];
    samlConnections: SAMLConnection[];
    allSAMLProviders: SAMLProvider[];
}

export default function SettingsPage() {
    const {user} = useAuth();
    const {theme, setTheme, isLoading: themeLoading} = useThemeWithLoading();
    const router = useRouter();
    const {toast} = useToast();
    const [isLoading, setIsLoading] = useState(false);
    const [isFetching, setIsFetching] = useState(true);
    const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
    const [isResettingPassword, setIsResettingPassword] = useState(false);
    const isMobile = useMediaQuery("(max-width: 640px)");

    // SSO connections state
    const [ssoData, setSsoData] = useState<SsoData>({
        connections: [],
        allProviders: [],
        samlConnections: [],
        allSAMLProviders: [],
    });
    const [isSsoLoading, setIsSsoLoading] = useState(true);

    // Original saved values - these don't change unless we explicitly save
    const [savedValues, setSavedValues] = useState<FormState | null>(null);

    const [timezoneConfig, setTimezoneConfig] = useState<TimezoneConfig>({
        allowUserTimezone: true,
        timezone: 'UTC',
        source: 'system',
    });

    // Current form values that the user is editing
    const [formState, setFormState] = useState<FormState>({
        name: '',
        enableNotifications: true,
        timezone: null,
    });

    // Fetch current settings
    useEffect(() => {
        async function fetchSettings() {
            try {
                setIsFetching(true);
                const [settingsRes, tzRes] = await Promise.all([
                    fetch('/api/auth/settings'),
                    fetch('/api/config/timezone'),
                ]);

                if (tzRes.ok) {
                    const tzData = await tzRes.json();
                    setTimezoneConfig(tzData);
                }

                if (settingsRes.ok) {
                    const data = await settingsRes.json();

                    const initialValues: FormState = {
                        name: user?.name || '',
                        enableNotifications: data.enableNotifications !== undefined
                            ? data.enableNotifications
                            : true,
                        timezone: data.timezone ?? null,
                    };

                    setSavedValues(initialValues);
                    setFormState(initialValues);
                }
            } catch (error) {
                console.error('Failed to fetch settings:', error);
                toast({
                    title: 'Error',
                    description: 'Failed to load your settings. Please try again.',
                    variant: 'destructive',
                });
            } finally {
                setIsFetching(false);
            }
        }

        if (user) {
            fetchSettings();
        }
    }, [user, toast]);

    // Fetch SSO connections
    useEffect(() => {
        async function fetchSsoConnections() {
            try {
                setIsSsoLoading(true);
                const response = await fetch('/api/auth/connections');
                if (response.ok) {
                    const data = await response.json();
                    setSsoData(data);
                }
            } catch (error) {
                console.error('Failed to fetch SSO connections:', error);
                // Don't show error toast for SSO data as it's not critical
            } finally {
                setIsSsoLoading(false);
            }
        }

        if (user) {
            fetchSsoConnections();
        }
    }, [user]);

    // Check if there are unsaved changes
    const hasChanges = savedValues ? (
        formState.name !== savedValues.name ||
        formState.enableNotifications !== savedValues.enableNotifications ||
        formState.timezone !== savedValues.timezone
    ) : false;

    // Handle theme toggle - now much simpler
    const handleThemeToggle = (newTheme: string) => {
        setTheme(newTheme);
    };

    // Handle name change
    const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormState(prev => ({...prev, name: e.target.value}));
    };

    // Handle notification toggle
    const handleNotificationToggle = (checked: boolean) => {
        setFormState(prev => ({...prev, enableNotifications: checked}));
    };

    // Handle password reset request
    const handlePasswordReset = async () => {
        setIsResettingPassword(true);
        try {
            const response = await fetch('/api/auth/reset-password/request', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
            });

            if (!response.ok) {
                throw new Error('Failed to request password reset');
            }

            await response.json();

            toast({
                title: 'Password reset email sent',
                description: 'Check your email for a link to reset your password.',
            });

            setIsResetDialogOpen(false);
        } catch (error) {
            toast({
                title: 'Error',
                description: error instanceof Error ? error.message : 'An error occurred',
                variant: 'destructive',
            });
        } finally {
            setIsResettingPassword(false);
        }
    };

    // Handle save
    const handleSave = async () => {
        if (!hasChanges || !savedValues) return;

        setIsLoading(true);
        try {
            const response = await fetch('/api/auth/settings', {
                method: 'PATCH',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify(formState),
            });

            if (!response.ok) throw new Error('Failed to update settings');

            // Update saved values to reflect the new saved state
            setSavedValues(formState);

            toast({
                title: 'Settings saved',
                description: 'Your settings have been updated successfully.',
            });

            // Refresh the router to update any server-side data
            router.refresh();

        } catch (error) {
            toast({
                title: 'Error',
                description: error instanceof Error ? error.message : 'An error occurred',
                variant: 'destructive',
            });
        } finally {
            setIsLoading(false);
        }
    };

    // Handle cancel/revert changes
    const handleCancel = () => {
        if (savedValues) {
            setFormState(savedValues);
        }
    };

    if (isFetching || themeLoading) {
        return (
            <div className="flex items-center justify-center h-full">
                <Loader2 className="h-8 w-8 animate-spin text-primary"/>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background">

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    handleSave();
                }}
                className="container max-w-6xl px-4 md:px-6 space-y-4 md:space-y-6 pb-20 md:pb-8"
            >
                {/* Header */}
                <div
                    className="sticky top-0 z-10 bg-background pt-4 pb-2 mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
                        <p className="text-sm text-muted-foreground mt-1">
                            Manage your account and security
                        </p>
                    </div>

                    <AnimatePresence>
                        {hasChanges && (
                            <motion.div
                                initial={{opacity: 0, y: 10}}
                                animate={{opacity: 1, y: 0}}
                                exit={{opacity: 0, y: 10}}
                                transition={{duration: 0.15}}
                                className="hidden sm:flex gap-2"
                            >
                                <Button type="button" variant="outline" onClick={handleCancel}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={isLoading} className="min-w-[110px]">
                                    {isLoading ? (
                                        <Loader2 className="h-4 w-4 animate-spin"/>
                                    ) : (
                                        <>
                                            <Save className="mr-2 h-4 w-4"/>
                                            Save Changes
                                        </>
                                    )}
                                </Button>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <Tabs defaultValue="account">
                    <TabsList>
                        <TabsTrigger value="account">Account</TabsTrigger>
                        <TabsTrigger value="security">Security</TabsTrigger>
                    </TabsList>

                    <TabsContent value="account" className="space-y-4 md:space-y-6 mt-4">
                        <div className="grid lg:grid-cols-2 gap-4 md:gap-6 items-start">
                        {/* Profile card */}
                        <Card className="border shadow-sm">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-lg">Profile</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="grid sm:grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="name" className="text-sm font-medium">Display Name</Label>
                                        <Input
                                            id="name"
                                            value={formState.name}
                                            onChange={handleNameChange}
                                            placeholder="Enter your display name"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="email" className="text-sm font-medium">Email</Label>
                                        <Input id="email" value={user?.email} disabled className="bg-muted cursor-not-allowed"/>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Preferences card: appearance, timezone, notifications */}
                        <Card className="border shadow-sm">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-lg">Preferences</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-5">
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium">Theme</Label>
                                    <div className="grid grid-cols-2 gap-3">
                                        <ThemeButton
                                            isActive={theme === 'light'}
                                            onClick={() => handleThemeToggle('light')}
                                            icon={<Sun className="h-4 w-4"/>}
                                            name="Light"
                                            disabled={themeLoading}
                                        />
                                        <ThemeButton
                                            isActive={theme === 'dark'}
                                            onClick={() => handleThemeToggle('dark')}
                                            icon={<Moon className="h-4 w-4"/>}
                                            name="Dark"
                                            disabled={themeLoading}
                                        />
                                    </div>
                                </div>

                                {timezoneConfig.allowUserTimezone && (
                                    <div className="space-y-2">
                                        <Label className="text-sm font-medium flex items-center gap-1.5">
                                            <Globe className="h-4 w-4 text-muted-foreground"/>
                                            Timezone
                                        </Label>
                                        <SearchableSelect
                                            value={formState.timezone ?? '__system__'}
                                            onValueChange={(value) =>
                                                setFormState(prev => ({
                                                    ...prev,
                                                    timezone: value === '__system__' ? null : value,
                                                }))
                                            }
                                            placeholder="Select timezone"
                                            searchPlaceholder="Search timezones..."
                                            items={[
                                                {
                                                    value: '__system__',
                                                    label: `System Default (${timezoneConfig.timezone})`,
                                                    searchValue: 'system default',
                                                },
                                            ]}
                                            groups={Object.entries(getTimezonesByRegion()).map(([region, tzs]) => ({
                                                heading: region,
                                                items: tzs.map(tz => ({
                                                    value: tz.value,
                                                    label: `${tz.label} (${tz.value})`,
                                                    searchValue: `${tz.label} ${tz.value} ${region}`,
                                                })),
                                            }))}
                                        />
                                    </div>
                                )}

                                <Separator/>

                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <Bell className="h-4 w-4 text-muted-foreground"/>
                                        <div>
                                            <p className="text-sm font-medium">Email notifications</p>
                                            <p className="text-xs text-muted-foreground">Request approvals and other account events</p>
                                        </div>
                                    </div>
                                    <Switch
                                        checked={formState.enableNotifications}
                                        onCheckedChange={handleNotificationToggle}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                        </div>

                        <ConnectedSsoProviders
                            connections={ssoData.connections}
                            allProviders={ssoData.allProviders}
                            samlConnections={ssoData.samlConnections}
                            allSAMLProviders={ssoData.allSAMLProviders}
                            isLoading={isSsoLoading}
                        />

                        <SpellcheckerSettingsLink/>
                    </TabsContent>

                    <TabsContent value="security" className="space-y-4 md:space-y-6 mt-4">
                        {/* Password card */}
                        <Card className="border shadow-sm">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <Lock className="h-4 w-4 text-muted-foreground"/>
                                    Password
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center justify-between gap-3">
                                    <p className="text-sm text-muted-foreground">
                                        Send yourself a password reset link by email
                                    </p>
                                    <Button variant="outline" size="sm" onClick={() => setIsResetDialogOpen(true)}>
                                        Reset Password
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        <AuthMethodsSection/>
                    </TabsContent>
                </Tabs>

                {/* Password Reset Dialog */}
                <Dialog open={isResetDialogOpen} onOpenChange={setIsResetDialogOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Reset Password</DialogTitle>
                            <DialogDescription>
                                This will send a password reset link to your email address: {user?.email}
                            </DialogDescription>
                        </DialogHeader>
                        <p className="text-sm text-muted-foreground">
                            For security reasons, you will be logged out of all devices after resetting your password.
                        </p>
                        <DialogFooter>
                            <Button
                                variant="outline"
                                onClick={() => setIsResetDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handlePasswordReset}
                                disabled={isResettingPassword}
                            >
                                {isResettingPassword ? (
                                    <>
                                        <Loader2 className="mr-2 h-4 w-4 animate-spin"/>
                                        Sending...
                                    </>
                                ) : 'Send Reset Link'}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Mobile fixed save button */}
                {isMobile && hasChanges && (
                    <motion.div
                        initial={{y: 100, opacity: 0}}
                        animate={{y: 0, opacity: 1}}
                        exit={{y: 100, opacity: 0}}
                        className="fixed bottom-0 left-0 right-0 p-4 bg-background/95 backdrop-blur-sm border-t z-40"
                    >
                        <div className="flex gap-3 max-w-sm mx-auto">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleCancel}
                                className="flex-1 h-11"
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={isLoading}
                                className="flex-1 h-11"
                            >
                                {isLoading ? (
                                    <Loader2 className="h-4 w-4 animate-spin"/>
                                ) : (
                                    <>
                                        <Save className="mr-2 h-4 w-4"/>
                                        Save
                                    </>
                                )}
                            </Button>
                        </div>
                    </motion.div>
                )}
            </form>
        </div>
    );
}

// A component for theme selection buttons
function ThemeButton({
                         isActive,
                         onClick,
                         icon,
                         name,
                         disabled = false
                     }: {
    isActive: boolean;
    onClick: () => void;
    icon: React.ReactNode;
    name: string;
    disabled?: boolean;
}) {
    return (
        <Button
            type="button"
            variant={isActive ? "default" : "outline"}
            className="w-full justify-between h-11 px-4"
            onClick={onClick}
            disabled={disabled}
        >
            <span className="flex items-center gap-2 font-medium">
                {icon}
                {name}
            </span>
            {isActive && <Check className="h-4 w-4"/>}
        </Button>
    );
}