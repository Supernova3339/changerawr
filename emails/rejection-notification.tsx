import * as React from 'react';
import {Section} from '@react-email/components';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, AccentBlock, accents} from './_components/EmailLayout';
import {EmailButton} from './_components/EmailButton';
import {actionPhrase} from './_lib/action-phrase';

interface RejectionNotificationEmailProps {
    recipientName?: string;
    projectName: string;
    requestType: string;
    entryTitle?: string;
    adminName?: string;
    feedback?: string;
    dashboardUrl: string;
}

export const RejectionNotificationEmail: React.FC<RejectionNotificationEmailProps> = ({
    recipientName,
    projectName,
    requestType,
    entryTitle,
    adminName = 'An administrator',
    feedback,
    dashboardUrl,
}) => (
    <EmailLayout
        title="Request Not Approved"
        preview={`${adminName} did not approve your request in ${projectName}.`}
        accent={accents.danger}
        footerNote="This is an automated notification from Changerawr. You received it because notifications are enabled in your account settings."
    >
        <EmailHeading>Request not approved</EmailHeading>
        <EmailSubheading>Your request has been reviewed</EmailSubheading>

        <EmailText>Hi {recipientName || 'there'},</EmailText>
        <EmailText>
            {adminName} did not approve your request to {actionPhrase(requestType, entryTitle, projectName)}.
        </EmailText>

        {feedback ? (
            <AccentBlock accent={accents.danger} label={`Note from ${adminName}`}>
                {feedback}
            </AccentBlock>
        ) : (
            <EmailText>If you have questions about this decision, please reach out to {adminName}.</EmailText>
        )}

        <Section style={{margin: '8px 0'}}>
            <EmailButton href={dashboardUrl} accentColor={accents.neutral.base}>
                View dashboard
            </EmailButton>
        </Section>
    </EmailLayout>
);

export default RejectionNotificationEmail;
