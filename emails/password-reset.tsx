import * as React from 'react';
import {Section, Text} from '@react-email/components';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, EmailDivider, accents} from './_components/EmailLayout';
import {EmailButton} from './_components/EmailButton';
import {personalizedGreeting, theme} from './_lib/theme';

interface PasswordResetEmailProps {
    resetLink: string;
    recipientName?: string;
    recipientEmail: string;
    expiresInMinutes: number;
}

export const PasswordResetEmail: React.FC<PasswordResetEmailProps> = ({
    resetLink,
    recipientName,
    recipientEmail,
    expiresInMinutes = 60,
}) => (
    <EmailLayout
        title="Reset Your Password"
        preview={`Reset your Changerawr password - this link expires in ${expiresInMinutes} minutes.`}
        accent={accents.brand}
        footerNote={`This email was sent to ${recipientEmail}.`}
    >
        <EmailHeading>Reset your password</EmailHeading>
        <EmailSubheading>We received a request to reset your password</EmailSubheading>

        <EmailText>{personalizedGreeting(recipientName, recipientEmail)}</EmailText>
        <EmailText>
            Use the button below to set a new password. This link is only valid for the next {expiresInMinutes} minutes.
        </EmailText>

        <Section style={{textAlign: 'center', margin: '28px 0'}}>
            <EmailButton href={resetLink} fullWidth>
                Reset password
            </EmailButton>
        </Section>

        <EmailText muted>If the button doesn&apos;t work, copy and paste this link into your browser:</EmailText>
        <Text style={{color: theme.colors.brand, fontSize: '13px', margin: '0 0 24px', wordBreak: 'break-all'}}>
            {resetLink}
        </Text>

        <EmailDivider />

        <EmailText muted style={{margin: 0}}>
            If you didn&apos;t request a password reset, you can safely ignore this email. Someone may have entered
            your email address by accident.
        </EmailText>
    </EmailLayout>
);

export default PasswordResetEmail;
