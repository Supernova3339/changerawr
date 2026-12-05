'use client'

import React, { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowLeft, Loader2, ShieldCheck, CheckCircle2, KeyRound } from 'lucide-react'
import { ErrorAlert } from '@/components/ui/error-alert'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '@/context/auth'

const codeSchema = z.object({
    code: z.string().min(6, 'Enter the 6-digit code or an 8-character backup code'),
})

type CodeForm = z.infer<typeof codeSchema>

export default function TwoFactorPage() {
    const router = useRouter()
    const { user, isLoading: authLoading } = useAuth()
    const [error, setError] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [sessionToken, setSessionToken] = useState<string | null>(null)
    const [isSuccess, setIsSuccess] = useState(false)
    const [useBackupCode, setUseBackupCode] = useState(false)

    const form = useForm<CodeForm>({
        resolver: zodResolver(codeSchema),
        defaultValues: {
            code: ''
        }
    })

    useEffect(() => {
        const token = sessionStorage.getItem('2faSessionToken')

        if (!token) {
            router.push('/login')
            return
        }

        setSessionToken(token)
        sessionStorage.removeItem('2faSessionToken')
        sessionStorage.removeItem('2faType')
    }, [router])

    // Redirect to dashboard when user is authenticated
    useEffect(() => {
        if (user && !authLoading) {
            router.push('/dashboard')
        }
    }, [user, authLoading, router])

    const handleSubmit = async (data: CodeForm) => {
        if (!sessionToken) return

        try {
            setError('')
            setIsLoading(true)

            const response = await fetch('/api/auth/login/second-factor', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ sessionToken, code: data.code }),
                credentials: 'include'
            })

            if (!response.ok) {
                const errorData = await response.json()
                throw new Error(errorData.error || 'Invalid code')
            }

            setIsSuccess(true)

            // Force refresh the page to update auth context
            window.location.href = '/dashboard'
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Invalid code')
            form.reset()
        } finally {
            setIsLoading(false)
        }
    }

    if (!sessionToken) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading...</span>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4">
            <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="w-full max-w-sm"
            >
                <div className="text-center mb-6">
                    <span className="text-lg font-semibold tracking-tight">Changerawr</span>
                </div>

                <Card className="shadow-sm">
                    <CardHeader className="space-y-1 text-center">
                        <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-2">
                            <ShieldCheck className="h-6 w-6 text-primary" />
                        </div>
                        <CardTitle className="text-xl">Two-factor authentication</CardTitle>
                        <CardDescription>
                            {useBackupCode
                                ? 'Enter one of your backup codes'
                                : 'Enter the code from your authenticator app'}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <AnimatePresence mode="wait">
                            {isSuccess ? (
                                <motion.div
                                    key="success"
                                    initial={{ opacity: 0, scale: 0.95 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    className="py-8 text-center"
                                >
                                    <div className="mx-auto w-16 h-16 bg-emerald-50 dark:bg-emerald-950/40 rounded-full flex items-center justify-center mb-4">
                                        <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                                    </div>
                                    <h3 className="text-lg font-semibold mb-2">Verified</h3>
                                    <p className="text-muted-foreground">Redirecting to dashboard...</p>
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="form"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="space-y-4"
                                >
                                    {error && <ErrorAlert message={error} />}

                                    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                                        <div className="space-y-2">
                                            <Label htmlFor="code">{useBackupCode ? 'Backup code' : 'Verification code'}</Label>
                                            <Input
                                                id="code"
                                                {...form.register('code')}
                                                placeholder={useBackupCode ? 'XXXXX-XXXXX' : '000000'}
                                                autoComplete="one-time-code"
                                                autoFocus
                                                disabled={isLoading}
                                                className={useBackupCode ? 'font-mono' : 'font-mono text-lg tracking-widest text-center'}
                                                maxLength={useBackupCode ? 11 : 6}
                                                startIcon={<KeyRound />}
                                            />
                                            {form.formState.errors.code && (
                                                <p className="text-sm text-destructive">
                                                    {form.formState.errors.code.message}
                                                </p>
                                            )}
                                        </div>
                                        <Button type="submit" className="w-full h-11" disabled={isLoading}>
                                            {isLoading ? (
                                                <>
                                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                    Verifying...
                                                </>
                                            ) : (
                                                'Verify'
                                            )}
                                        </Button>
                                    </form>

                                    <Button
                                        variant="link"
                                        className="w-full text-muted-foreground"
                                        onClick={() => {
                                            setUseBackupCode(!useBackupCode)
                                            form.reset()
                                            setError('')
                                        }}
                                        disabled={isLoading}
                                    >
                                        {useBackupCode ? 'Use authenticator code instead' : 'Use a backup code instead'}
                                    </Button>

                                    <div className="relative">
                                        <div className="absolute inset-0 flex items-center">
                                            <span className="w-full border-t" />
                                        </div>
                                        <div className="relative flex justify-center text-xs uppercase">
                                            <span className="bg-background px-2 text-muted-foreground">or</span>
                                        </div>
                                    </div>

                                    <Button
                                        variant="outline"
                                        className="w-full"
                                        onClick={() => router.push('/login')}
                                        disabled={isLoading}
                                    >
                                        <ArrowLeft className="mr-2 h-4 w-4" />
                                        Back to login
                                    </Button>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </CardContent>
                </Card>
            </motion.div>
        </div>
    )
}
