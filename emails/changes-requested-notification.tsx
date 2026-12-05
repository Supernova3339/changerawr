import * as React from 'react';
import {Section} from '@react-email/components';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, AccentBlock, accents} from './_components/EmailLayout';
import {EmailButton} from './_components/EmailButton';
import {actionPhrase} from './_lib/action-phrase';

interface ChangesRequestedNotificationEmailProps {
    recipientName?: string;
    projectName: string;
    requestType: string;
    entryTitle?: string;
    adminName?: string;
    feedback: string;
    entryUrl: string;
    dashboardUrl: string;
}

export const ChangesRequestedNotificationEmail: React.FC<ChangesRequestedNotificationEmailProps> = ({
    recipientName,
    projectName,
    requestType,
    entryTitle,
    adminName = 'An administrator',
    feedback,
    entryUrl,
    dashboardUrl,
}) => (
    <EmailLayout
        title="Changes Requested"
        preview={`${adminName} requested changes on your request in ${projectName}.`}
        accent={accents.warning}
        footerNote="This is an automated notification from Changerawr. You received it because notifications are enabled in your account settings."
    >
        <EmailHeading>Changes requested</EmailHeading>
        <EmailSubheading>Your request needs some updates before it can be approved</EmailSubheading>

        <EmailText>Hi {recipientName || 'there'},</EmailText>
        <EmailText>
            {adminName} reviewed your request to {actionPhrase(requestType, entryTitle, projectName)} and is asking
            for some changes before it can be approved.
        </EmailText>

        <AccentBlock accent={accents.warning} label={`Feedback from ${adminName}`}>
            {feedback}
        </AccentBlock>

        <EmailText>Make the necessary changes and resubmit when ready.</EmailText>

        <Section style={{margin: '8px 0'}}>
            <EmailButton href={entryUrl} accentColor={accents.warning.base}>
                Open entry
            </EmailButton>
            {' '}
            <EmailButton href={dashboardUrl} variant="secondary">
                View dashboard
            </EmailButton>
        </Section>
    </EmailLayout>
);

export default ChangesRequestedNotificationEmail;
