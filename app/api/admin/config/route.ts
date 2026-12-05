import {NextRequest, NextResponse} from 'next/server'
import {validateAuthAndGetUser} from '@/lib/utils/changelog'
import {createAuditLog} from '@/lib/utils/auditLog'
import {db} from '@/lib/db'
import {z} from 'zod'
import {TelemetryService} from '@/lib/services/telemetry/service'
import {TelemetryState} from '@prisma/client'
import {SponsorService} from '@/lib/services/sponsor/service'
import {notifyAgent} from '@/lib/custom-domains/ssl/webhook'

function buildConfigSchema(sponsored: boolean) {
    return z.object({
        defaultInvitationExpiry: z.number().min(1).max(30),
        requireApprovalForChangelogs: z.boolean(),
        // -1 ("unlimited") is always accepted so a previously-licensed value
        // doesn't fail validation after the license lapses; enforcement falls
        // back to the unlicensed cap in that case (see SponsorService.checkEntryAllowed).
        maxChangelogEntriesPerProject: z.union([
            z.literal(-1),
            z.number().min(10).max(sponsored ? 999999 : 10000),
        ]),
        // -1 ("unlimited") is always accepted so a previously-licensed value
        // doesn't fail validation after the license lapses; enforcement falls
        // back to the unlicensed cap in that case (see SponsorService.getMaxRevisionsPerEntry).
        maxRevisionsPerEntry: z.union([
            z.literal(-1),
            z.number().min(5).max(sponsored ? 10000 : 500),
        ]),
        enableAnalytics: z.boolean(),
        enableNotifications: z.boolean(),
        allowTelemetry: z.enum(['prompt', 'enabled', 'disabled']),
        adminOnlyApiKeyCreation: z.boolean(),
        timezone: z.string().min(1).max(100).default('UTC'),
        allowUserTimezone: z.boolean(),
        customDateTemplates: z.array(z.object({
            format: z.string().min(1).max(200),
            label: z.string().min(1).max(100),
        })).nullable().optional(),
        panelIpWhitelistEnabled: z.boolean().default(false),
        panelIpWhitelist: z.array(z.string()).default([]),
        requireMfa: z.enum(['OFF', 'ADMINS_ONLY', 'ALL']).default('OFF'),
        passwordMinLength: z.number().min(8).max(128),
        passwordRequireUppercase: z.boolean(),
        passwordRequireLowercase: z.boolean(),
        passwordRequireNumber: z.boolean(),
        passwordRequireSymbol: z.boolean(),
    })
}

// Helper functions to map telemetry states
function mapTelemetryStateToString(state: TelemetryState): 'prompt' | 'enabled' | 'disabled' {
    switch (state) {
        case TelemetryState.PROMPT:
            return 'prompt';
        case TelemetryState.ENABLED:
            return 'enabled';
        case TelemetryState.DISABLED:
            return 'disabled';
        default:
            return 'prompt';
    }
}

function mapStringToTelemetryState(state: 'prompt' | 'enabled' | 'disabled'): TelemetryState {
    switch (state) {
        case 'prompt':
            return TelemetryState.PROMPT;
        case 'enabled':
            return TelemetryState.ENABLED;
        case 'disabled':
            return TelemetryState.DISABLED;
        default:
            return TelemetryState.PROMPT;
    }
}

/**
 * @method GET
 * @description Fetches the system configuration for the authenticated user
 */
export async function GET() {
    try {
        const user = await validateAuthAndGetUser()

        if (user.role !== 'ADMIN') {
            return NextResponse.json(
                {error: 'Not authorized'},
                {status: 403}
            )
        }

        const config = await db.systemConfig.findFirst()

        if (!config) {
            // Return default configuration if none exists
            return NextResponse.json({
                defaultInvitationExpiry: 7,
                requireApprovalForChangelogs: true,
                maxChangelogEntriesPerProject: 100,
                maxRevisionsPerEntry: 50,
                enableAnalytics: true,
                enableNotifications: true,
                allowTelemetry: 'prompt',
                adminOnlyApiKeyCreation: false,
                timezone: 'UTC',
                allowUserTimezone: true,
                customDateTemplates: null,
                nginxAgentConfigured: !!(process.env.INTERNAL_API_SECRET && process.env.NGINX_AGENT_URL),
                requireMfa: 'OFF',
                passwordMinLength: 8,
                passwordRequireUppercase: false,
                passwordRequireLowercase: false,
                passwordRequireNumber: false,
                passwordRequireSymbol: false,
            })
        }

        // Check sponsor/license status
        const sponsorStatus = await SponsorService.getLicenseStatus()

        // Map database telemetry state to frontend format
        const mappedConfig = {
            defaultInvitationExpiry: config.defaultInvitationExpiry,
            requireApprovalForChangelogs: config.requireApprovalForChangelogs,
            maxChangelogEntriesPerProject: config.maxChangelogEntriesPerProject,
            maxRevisionsPerEntry: config.maxRevisionsPerEntry,
            enableAnalytics: config.enableAnalytics,
            enableNotifications: config.enableNotifications,
            allowTelemetry: mapTelemetryStateToString(config.allowTelemetry),
            adminOnlyApiKeyCreation: config.adminOnlyApiKeyCreation,
            timezone: config.timezone,
            allowUserTimezone: config.allowUserTimezone,
            customDateTemplates: config.customDateTemplates as { format: string; label: string }[] | null,
            sponsorActive: sponsorStatus.active,
            telemetryInstanceId: config.telemetryInstanceId,
            panelIpWhitelistEnabled: config.panelIpWhitelistEnabled,
            panelIpWhitelist: config.panelIpWhitelist,
            nginxAgentConfigured: !!(process.env.INTERNAL_API_SECRET && process.env.NGINX_AGENT_URL),
            requireMfa: config.requireMfa,
            passwordMinLength: config.passwordMinLength,
            passwordRequireUppercase: config.passwordRequireUppercase,
            passwordRequireLowercase: config.passwordRequireLowercase,
            passwordRequireNumber: config.passwordRequireNumber,
            passwordRequireSymbol: config.passwordRequireSymbol,
        }

        return NextResponse.json(mappedConfig)
    } catch (error) {
        console.error('Error fetching system configuration:', error)
        return NextResponse.json(
            {error: 'Failed to fetch system configuration'},
            {status: 500}
        )
    }
}

/**
 * @method PATCH
 * @description Updates the system configuration for the authenticated user
 */
export async function PATCH(request: NextRequest) {
    try {
        const user = await validateAuthAndGetUser()

        if (user.role !== 'ADMIN') {
            return NextResponse.json(
                {error: 'Not authorized'},
                {status: 403}
            )
        }

        // Extract the requesting admin's IP for the whitelist fail-safe
        const adminIp = request.headers.get('x-forwarded-for')?.split(',')[0].trim()
            || request.headers.get('x-real-ip')
            || null

        const body = await request.json()

        const sponsorStatus = await SponsorService.getLicenseStatus()
        const systemConfigSchema = buildConfigSchema(sponsorStatus.active)
        const validatedData = systemConfigSchema.parse(body)

        // Fail-safe: if enabling the whitelist, ensure the admin's own IP is included.
        // This prevents an admin from accidentally locking themselves out.
        let whitelistAutoAdded = false
        if (validatedData.panelIpWhitelistEnabled && adminIp) {
            const alreadyIncluded = validatedData.panelIpWhitelist.some(entry => {
                // Simple exact-match check (CIDR ranges handled by the middleware)
                return entry === adminIp || entry.startsWith(adminIp + '/')
            })
            if (!alreadyIncluded) {
                validatedData.panelIpWhitelist = [...validatedData.panelIpWhitelist, adminIp]
                whitelistAutoAdded = true
            }
        }

        // Get current config to track changes
        const existingConfig = await db.systemConfig.findFirst()
        const isNewConfig = !existingConfig

        // Track what changes are being made
        const changes: Record<string, { from: unknown; to: unknown }> = {};

        if (existingConfig) {
            // Compare each field and track changes
            if (validatedData.defaultInvitationExpiry !== existingConfig.defaultInvitationExpiry) {
                changes.defaultInvitationExpiry = {
                    from: existingConfig.defaultInvitationExpiry,
                    to: validatedData.defaultInvitationExpiry
                }
            }

            if (validatedData.requireApprovalForChangelogs !== existingConfig.requireApprovalForChangelogs) {
                changes.requireApprovalForChangelogs = {
                    from: existingConfig.requireApprovalForChangelogs,
                    to: validatedData.requireApprovalForChangelogs
                }
            }

            if (validatedData.maxChangelogEntriesPerProject !== existingConfig.maxChangelogEntriesPerProject) {
                changes.maxChangelogEntriesPerProject = {
                    from: existingConfig.maxChangelogEntriesPerProject,
                    to: validatedData.maxChangelogEntriesPerProject
                }
            }

            if (validatedData.maxRevisionsPerEntry !== existingConfig.maxRevisionsPerEntry) {
                changes.maxRevisionsPerEntry = {
                    from: existingConfig.maxRevisionsPerEntry,
                    to: validatedData.maxRevisionsPerEntry
                }
            }

            if (validatedData.enableAnalytics !== existingConfig.enableAnalytics) {
                changes.enableAnalytics = {
                    from: existingConfig.enableAnalytics,
                    to: validatedData.enableAnalytics
                }
            }

            if (validatedData.enableNotifications !== existingConfig.enableNotifications) {
                changes.enableNotifications = {
                    from: existingConfig.enableNotifications,
                    to: validatedData.enableNotifications
                }
            }

            const currentTelemetryState = mapTelemetryStateToString(existingConfig.allowTelemetry)
            if (validatedData.allowTelemetry !== currentTelemetryState) {
                changes.allowTelemetry = {
                    from: currentTelemetryState,
                    to: validatedData.allowTelemetry
                }
            }

            if (validatedData.timezone !== existingConfig.timezone) {
                changes.timezone = {
                    from: existingConfig.timezone,
                    to: validatedData.timezone
                }
            }

            if (validatedData.allowUserTimezone !== existingConfig.allowUserTimezone) {
                changes.allowUserTimezone = {
                    from: existingConfig.allowUserTimezone,
                    to: validatedData.allowUserTimezone
                }
            }

            if (validatedData.panelIpWhitelistEnabled !== existingConfig.panelIpWhitelistEnabled) {
                changes.panelIpWhitelistEnabled = {
                    from: existingConfig.panelIpWhitelistEnabled,
                    to: validatedData.panelIpWhitelistEnabled
                }
            }

            if (JSON.stringify([...validatedData.panelIpWhitelist].sort()) !==
                JSON.stringify([...existingConfig.panelIpWhitelist].sort())) {
                changes.panelIpWhitelist = {
                    from: existingConfig.panelIpWhitelist,
                    to: validatedData.panelIpWhitelist
                }
            }

            if (validatedData.requireMfa !== existingConfig.requireMfa) {
                changes.requireMfa = {
                    from: existingConfig.requireMfa,
                    to: validatedData.requireMfa
                }
            }

            const passwordPolicyFields = [
                'passwordMinLength', 'passwordRequireUppercase', 'passwordRequireLowercase',
                'passwordRequireNumber', 'passwordRequireSymbol'
            ] as const
            for (const field of passwordPolicyFields) {
                if (validatedData[field] !== existingConfig[field]) {
                    changes[field] = {from: existingConfig[field], to: validatedData[field]}
                }
            }
        }

        // Handle telemetry configuration changes BEFORE updating the database
        if (changes.allowTelemetry) {
            try {
                console.log(`Telemetry state changing from ${changes.allowTelemetry.from} to ${changes.allowTelemetry.to}`)

                const telemetryConfig = await TelemetryService.getTelemetryConfig()

                if (validatedData.allowTelemetry === 'enabled') {
                    if (!telemetryConfig.instanceId) {
                        console.log('Enabling telemetry - registering new instance')
                        // Register instance if enabling telemetry for the first time
                        const instanceId = await TelemetryService.registerInstance()
                        console.log('Telemetry enabled with new instance ID:', instanceId)

                        // Update telemetry config with new instance ID
                        await TelemetryService.updateTelemetryConfig({
                            allowTelemetry: 'enabled',
                            instanceId
                        })
                    } else if (changes.allowTelemetry.from === 'disabled') {
                        console.log('Re-enabling telemetry - reactivating instance:', telemetryConfig.instanceId)
                        // Reactivate existing instance
                        try {
                            await TelemetryService.reactivateInstance(telemetryConfig.instanceId)
                            console.log('Instance reactivated successfully')
                        } catch (reactivationError) {
                            console.warn('Failed to reactivate instance, but continuing:', reactivationError)
                        }

                        // Update telemetry config
                        await TelemetryService.updateTelemetryConfig({
                            allowTelemetry: 'enabled',
                            instanceId: telemetryConfig.instanceId
                        })
                        console.log('Telemetry reactivated for instance:', telemetryConfig.instanceId)
                    } else {
                        console.log('Telemetry already enabled, just updating config')
                        await TelemetryService.updateTelemetryConfig({
                            allowTelemetry: 'enabled',
                            instanceId: telemetryConfig.instanceId
                        })
                    }
                } else if (validatedData.allowTelemetry === 'disabled' && telemetryConfig.instanceId) {
                    console.log('Disabling telemetry - deactivating instance:', telemetryConfig.instanceId)
                    // Deactivate instance if disabling telemetry
                    try {
                        await TelemetryService.deactivateInstance(telemetryConfig.instanceId)
                        console.log('Instance deactivated successfully')
                    } catch (deactivationError) {
                        console.warn('Failed to deactivate instance:', deactivationError)
                    }

                    await TelemetryService.updateTelemetryConfig({
                        allowTelemetry: 'disabled',
                        instanceId: telemetryConfig.instanceId
                    })
                    console.log('Telemetry disabled')
                } else {
                    console.log('Updating telemetry state to:', validatedData.allowTelemetry)
                    // Just update the state for prompt mode
                    await TelemetryService.updateTelemetryConfig({
                        allowTelemetry: validatedData.allowTelemetry,
                        instanceId: telemetryConfig.instanceId
                    })
                }
            } catch (telemetryError) {
                console.error('Failed to update telemetry configuration:', telemetryError)

                // Create audit log for telemetry update failure
                try {
                    await createAuditLog(
                        'TELEMETRY_UPDATE_FAILURE',
                        user.id,
                        user.id,
                        {
                            requestedState: validatedData.allowTelemetry,
                            error: telemetryError instanceof Error ? telemetryError.message : 'Unknown error'
                        }
                    );
                } catch (auditLogError) {
                    console.error('Failed to create telemetry failure audit log:', auditLogError);
                }

                return NextResponse.json(
                    {
                        error: 'Failed to update telemetry configuration',
                        details: telemetryError instanceof Error ? telemetryError.message : 'Unknown error'
                    },
                    {status: 500}
                );
            }
        }

        // Map telemetry state to database enum
        const dbTelemetryState = mapStringToTelemetryState(validatedData.allowTelemetry)

        // Prepare data for database update
        const configData = {
            defaultInvitationExpiry: validatedData.defaultInvitationExpiry,
            requireApprovalForChangelogs: validatedData.requireApprovalForChangelogs,
            maxChangelogEntriesPerProject: validatedData.maxChangelogEntriesPerProject,
            maxRevisionsPerEntry: validatedData.maxRevisionsPerEntry,
            enableAnalytics: validatedData.enableAnalytics,
            enableNotifications: validatedData.enableNotifications,
            allowTelemetry: dbTelemetryState,
            adminOnlyApiKeyCreation: validatedData.adminOnlyApiKeyCreation,
            timezone: validatedData.timezone,
            allowUserTimezone: validatedData.allowUserTimezone,
            customDateTemplates: validatedData.customDateTemplates ?? undefined,
            panelIpWhitelistEnabled: validatedData.panelIpWhitelistEnabled,
            panelIpWhitelist: validatedData.panelIpWhitelist,
            requireMfa: validatedData.requireMfa,
            passwordMinLength: validatedData.passwordMinLength,
            passwordRequireUppercase: validatedData.passwordRequireUppercase,
            passwordRequireLowercase: validatedData.passwordRequireLowercase,
            passwordRequireNumber: validatedData.passwordRequireNumber,
            passwordRequireSymbol: validatedData.passwordRequireSymbol,
        }

        // Update the system config in database
        const config = await db.systemConfig.upsert({
            where: {id: 1},
            update: configData,
            create: {
                id: 1,
                ...configData,
            },
        })

        // Create appropriate audit log based on operation
        try {
            if (isNewConfig) {
                // This is the initial configuration
                await createAuditLog(
                    'CREATE_SYSTEM_CONFIG',
                    user.id,
                    user.id,
                    {
                        config: {
                            defaultInvitationExpiry: config.defaultInvitationExpiry,
                            requireApprovalForChangelogs: config.requireApprovalForChangelogs,
                            maxChangelogEntriesPerProject: config.maxChangelogEntriesPerProject,
                            maxRevisionsPerEntry: config.maxRevisionsPerEntry,
                            enableAnalytics: config.enableAnalytics,
                            enableNotifications: config.enableNotifications,
                            allowTelemetry: mapTelemetryStateToString(config.allowTelemetry),
                        }
                    }
                );
            } else if (Object.keys(changes).length > 0) {
                // This is an update to existing configuration
                await createAuditLog(
                    'UPDATE_SYSTEM_CONFIG',
                    user.id,
                    user.id,
                    {
                        changes,
                        changeCount: Object.keys(changes).length
                    }
                );
            }
        } catch (auditLogError) {
            console.error('Failed to create audit log:', auditLogError);
            // Continue execution even if audit log creation fails
        }

        // Return the updated config with mapped telemetry state
        const responseConfig = {
            defaultInvitationExpiry: config.defaultInvitationExpiry,
            requireApprovalForChangelogs: config.requireApprovalForChangelogs,
            maxChangelogEntriesPerProject: config.maxChangelogEntriesPerProject,
            maxRevisionsPerEntry: config.maxRevisionsPerEntry,
            enableAnalytics: config.enableAnalytics,
            enableNotifications: config.enableNotifications,
            allowTelemetry: mapTelemetryStateToString(config.allowTelemetry),
            adminOnlyApiKeyCreation: config.adminOnlyApiKeyCreation,
            timezone: config.timezone,
            allowUserTimezone: config.allowUserTimezone,
            customDateTemplates: config.customDateTemplates as { format: string; label: string }[] | null,
            panelIpWhitelistEnabled: config.panelIpWhitelistEnabled,
            panelIpWhitelist: config.panelIpWhitelist,
            requireMfa: config.requireMfa,
            passwordMinLength: config.passwordMinLength,
            passwordRequireUppercase: config.passwordRequireUppercase,
            passwordRequireLowercase: config.passwordRequireLowercase,
            passwordRequireNumber: config.passwordRequireNumber,
            passwordRequireSymbol: config.passwordRequireSymbol,
        }

        // Notify nginx-agent if the IP whitelist changed (fire-and-forget — never fail the request)
        const whitelistChanged = changes.panelIpWhitelistEnabled !== undefined
            || changes.panelIpWhitelist !== undefined
            || isNewConfig
        if (whitelistChanged) {
            notifyAgent({
                event: 'ip_whitelist.updated',
                enabled: config.panelIpWhitelistEnabled,
                whitelist: config.panelIpWhitelist,
            }).catch(err => console.warn('[ip-whitelist] Failed to notify nginx-agent:', err))
        }

        console.log('System configuration updated successfully')
        return NextResponse.json({
            ...responseConfig,
            ...(whitelistAutoAdded && {
                _warning: `Your current IP (${adminIp}) was automatically added to the whitelist to prevent lockout.`
            })
        })

    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                {error: 'Invalid configuration data', details: error.issues},
                {status: 400}
            )
        }

        console.error('Error updating system configuration:', error)
        return NextResponse.json(
            {error: 'Failed to update system configuration'},
            {status: 500}
        )
    }
}