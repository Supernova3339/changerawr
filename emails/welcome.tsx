import * as React from 'react';
import {Section} from '@react-email/components';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, accents} from './_components/EmailLayout';
import {EmailButton} from './_components/EmailButton';

interface WelcomeEmailProps {
    recipientName: string;
    recipientEmail: string;
    role: string;
    dashboardUrl: string;
}

const roleDescriptions: Record<string, string> = {
    ADMIN: 'As an admin, you can manage projects, users, and system settings.',
    STAFF: 'As a staff member, you can create and manage changelog entries for your projects.',
    VIEWER: 'You can view changelogs and activity across your projects.',
};

export const WelcomeEmail: React.FC<WelcomeEmailProps> = ({recipientName, recipientEmail, role, dashboardUrl}) => (
    <EmailLayout
        title="Welcome to Changerawr"
        preview={`Your Changerawr account is ready, ${recipientName}.`}
        accent={accents.brand}
        footerNote={`This email was sent to ${recipientEmail}.`}
    >
        <EmailHeading>🦖 Welcome to Changerawr</EmailHeading>
        <EmailSubheading>Your account is ready to go</EmailSubheading>

        <EmailText>Hi {recipientName},</EmailText>
        <EmailText>
            Your account has been created and you&apos;re all set. {roleDescriptions[role] || 'You can now sign in and get started.'}
        </EmailText>

        <Section style={{textAlign: 'center', margin: '28px 0'}}>
            <EmailButton href={dashboardUrl} fullWidth>
                Go to dashboard
            </EmailButton>
        </Section>

        <EmailText muted style={{margin: 0}}>
            If you weren&apos;t expecting this email, you can safely ignore it.
        </EmailText>
    </EmailLayout>
);

export default WelcomeEmail;
