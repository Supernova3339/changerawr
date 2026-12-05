import * as React from 'react';
import {Section} from '@react-email/components';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, AccentBlock, accents} from './_components/EmailLayout';
import {EmailButton} from './_components/EmailButton';
import {actionPhrase} from './_lib/action-phrase';

interface ApprovalNotificationEmailProps {
    recipientName?: string;
    projectName: string;
    requestType: string;
    entryTitle?: string;
    adminName?: string;
    feedback?: string;
    dashboardUrl: string;
}

export const ApprovalNotificationEmail: React.FC<ApprovalNotificationEmailProps> = ({
    recipientName,
    projectName,
    requestType,
    entryTitle,
    adminName = 'An administrator',
    feedback,
    dashboardUrl,
}) => (
    <EmailLayout
        title="Request Approved"
        preview={`${adminName} approved your request in ${projectName}.`}
        accent={accents.success}
        footerNote="This is an automated notification from Changerawr. You received it because notifications are enabled in your account settings."
    >
        <EmailHeading>Request approved</EmailHeading>
        <EmailSubheading>Your request has been reviewed</EmailSubheading>

        <EmailText>Hi {recipientName || 'there'},</EmailText>
        <EmailText>
            {adminName} approved your request to {actionPhrase(requestType, entryTitle, projectName)}.
        </EmailText>

        {feedback && (
            <AccentBlock accent={accents.success} label={`Note from ${adminName}`}>
                {feedback}
            </AccentBlock>
        )}

        <Section style={{margin: '8px 0'}}>
            <EmailButton href={dashboardUrl} accentColor={accents.success.base}>
                View dashboard
            </EmailButton>
        </Section>
    </EmailLayout>
);

export default ApprovalNotificationEmail;
