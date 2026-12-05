import {isValidElement} from 'react';
import {render} from '@react-email/render';
import {createTransport, type SendMailOptions} from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import {db} from '@/lib/db';
import type {SystemConfig} from '@prisma/client';

export interface SystemMailer {
    transporter: ReturnType<typeof createTransport>;
    systemEmail: string;
    /** The full system config row, for callers that need other fields (e.g. timezone). */
    config: SystemConfig;
}

/**
 * Builds a nodemailer transporter from the system-wide SMTP configuration
 * (`SystemConfig`), shared by every email that isn't sent through a
 * per-project SMTP config (password reset, request-status notifications,
 * schedule-published notifications, welcome emails).
 *
 * Returns `null` when the system email isn't configured - callers should
 * treat that as "skip sending, don't fail the calling action."
 */
export async function getSystemMailer(): Promise<SystemMailer | null> {
    const systemConfig = await db.systemConfig.findFirst({where: {id: 1}});

    if (!systemConfig || !systemConfig.systemEmail || !systemConfig.smtpHost) {
        return null;
    }

    const transporterOptions: SMTPTransport.Options = {
        host: systemConfig.smtpHost,
        port: systemConfig.smtpPort || 587,
        secure: !!systemConfig.smtpSecure,
        auth: systemConfig.smtpUser && systemConfig.smtpPassword
            ? {user: systemConfig.smtpUser, pass: systemConfig.smtpPassword}
            : undefined,
        tls: {rejectUnauthorized: !!systemConfig.smtpSecure},
    };

    return {
        transporter: createTransport(transporterOptions),
        systemEmail: systemConfig.systemEmail,
        config: systemConfig,
    };
}

/** Renders a react-email component to both HTML and plain-text bodies. */
export async function renderEmail(component: unknown): Promise<{html: string; text: string}> {
    if (!isValidElement(component)) {
        return {html: '', text: ''};
    }

    const [html, text] = await Promise.all([
        render(component, {pretty: true}),
        render(component, {plainText: true}),
    ]);

    return {html, text};
}

/** Sends a react-email component through the system mailer, or returns false if unconfigured/invalid. */
export async function sendSystemEmail(mailer: SystemMailer, options: Omit<SendMailOptions, 'from'> & {fromName?: string}): Promise<{messageId: string}> {
    const {fromName, ...rest} = options;
    const result = await mailer.transporter.sendMail({
        ...rest,
        from: `"${fromName || 'Changerawr'}" <${mailer.systemEmail}>`,
    });
    return {messageId: result.messageId};
}
