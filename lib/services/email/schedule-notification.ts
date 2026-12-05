import {db} from '@/lib/db';
import SchedulePublishedEmail from '@/emails/schedule-published';
import {getSystemMailer, renderEmail, sendSystemEmail} from '@/lib/services/email/transport';

interface SendScheduleNotificationParams {
    userId: string;
    entryId: string;
    projectId: string;
}

// Type for audit log details that contain staffUserId
interface AuditLogDetailsWithStaffUser {
    staffUserId?: string;
    entryId?: string;
    [key: string]: unknown;
}

/**
 * Sends a notification email to the user who scheduled an entry when it gets automatically published
 */
export async function sendSchedulePublishedNotification({
                                                            userId,
                                                            entryId,
                                                            projectId
                                                        }: SendScheduleNotificationParams): Promise<boolean> {
    try {
        // Get user details with settings
        const user = await db.user.findUnique({
            where: {id: userId},
            include: {settings: true}
        });

        if (!user) {
            console.log(`User ${userId} not found for schedule notification`);
            return false;
        }

        // Check if user wants notifications (default to true if no preference set)
        if (user.settings?.enableNotifications === false) {
            console.log(`User ${userId} has notifications disabled`);
            return false;
        }

        // Get the published entry with project details
        const entry = await db.changelogEntry.findUnique({
            where: {id: entryId},
            include: {
                changelog: {
                    include: {
                        project: true
                    }
                }
            }
        });

        if (!entry) {
            console.error(`Entry ${entryId} not found for schedule notification`);
            return false;
        }

        // Get system email configuration
        const mailer = await getSystemMailer();
        if (!mailer) {
            console.error('System email not configured for schedule notifications');
            return false;
        }

        // Prepare email content
        const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
        const publicChangelogUrl = entry.changelog.project.isPublic
            ? `${appUrl}/changelog/${projectId}`
            : undefined;

        // Resolve timezone: user preference > system default > UTC
        const effectiveTimezone = (user.settings?.timezone) || mailer.config.timezone || 'UTC';

        const emailProps = {
            recipientName: user.name || undefined,
            projectName: entry.changelog.project.name,
            entryTitle: entry.title,
            entryVersion: entry.version || undefined,
            publishedAt: entry.publishedAt || new Date(),
            dashboardUrl: `${appUrl}/dashboard`, // Added missing dashboardUrl
            viewEntryUrl: publicChangelogUrl,
            timezone: effectiveTimezone,
        };

        // Render the email template
        const emailComponent = SchedulePublishedEmail(emailProps);
        const {html, text} = await renderEmail(emailComponent);

        if (!html) {
            console.error('Failed to render schedule notification email template');
            return false;
        }

        // Send the email
        const subject = `🎉 Your scheduled entry "${entry.title}" is now live!`;

        const result = await sendSystemEmail(mailer, {
            to: user.email,
            subject,
            html,
            text,
        });

        // Log the notification in audit log
        await db.auditLog.create({
            data: {
                action: 'SCHEDULE_NOTIFICATION_SENT',
                userId: userId,
                targetUserId: userId,
                details: {
                    notificationType: 'schedule_published',
                    entryId: entry.id,
                    entryTitle: entry.title,
                    projectId: projectId,
                    projectName: entry.changelog.project.name,
                    messageId: result.messageId,
                    recipientEmail: user.email,
                    publishedAt: entry.publishedAt?.toISOString(),
                    timestamp: new Date().toISOString()
                }
            }
        });

        console.log(`Schedule notification sent to ${user.email} for entry ${entry.title}`);
        return true;

    } catch (error) {
        console.error('Failed to send schedule published notification:', error);

        // Log the error but don't throw - we don't want to fail the job execution
        try {
            await db.auditLog.create({
                data: {
                    action: 'SCHEDULE_NOTIFICATION_ERROR',
                    userId: userId,
                    targetUserId: userId,
                    details: {
                        error: error instanceof Error ? error.message : 'Unknown error',
                        entryId,
                        projectId,
                        timestamp: new Date().toISOString()
                    }
                }
            });
        } catch (auditError) {
            console.error('Failed to log schedule notification error:', auditError);
        }

        return false;
    }
}

/**
 * Helper function to get the user ID who scheduled an entry
 * This looks at audit logs to find who created the schedule
 */
export async function getScheduleCreatorUserId(entryId: string): Promise<string | null> {
    try {
        // Look for the most recent schedule creation audit log for this entry
        const auditLog = await db.auditLog.findFirst({
            where: {
                action: {
                    in: ['CHANGELOG_ENTRY_SCHEDULED', 'CHANGELOG_SCHEDULE_APPROVED']
                },
                details: {
                    path: ['entryId'],
                    equals: entryId
                }
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        if (auditLog) {
            // For approved schedules, get the original requester (staffUserId)
            if (auditLog.action === 'CHANGELOG_SCHEDULE_APPROVED') {
                const details = auditLog.details as AuditLogDetailsWithStaffUser;
                const staffUserId = details?.staffUserId;
                if (staffUserId && typeof staffUserId === 'string') {
                    return staffUserId;
                }
            }

            // For direct schedules, use the userId who performed the action
            return auditLog.userId;
        }

        // Fallback: look for schedule requests
        const scheduleRequest = await db.changelogRequest.findFirst({
            where: {
                type: 'ALLOW_SCHEDULE',
                changelogEntryId: entryId,
                status: 'APPROVED'
            },
            orderBy: {
                createdAt: 'desc'
            }
        });

        if (scheduleRequest?.staffId) {
            return scheduleRequest.staffId;
        }

        return null;
    } catch (error) {
        console.error('Failed to get schedule creator user ID:', error);
        return null;
    }
}