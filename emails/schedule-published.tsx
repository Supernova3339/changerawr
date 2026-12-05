import * as React from 'react';
import {Column, Row, Section, Text} from '@react-email/components';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, accents} from './_components/EmailLayout';
import {EmailButton} from './_components/EmailButton';
import {theme} from './_lib/theme';

interface SchedulePublishedEmailProps {
    recipientName?: string;
    projectName: string;
    entryTitle: string;
    entryVersion?: string;
    publishedAt: Date;
    viewEntryUrl?: string;
    timezone?: string;
}

function DetailRow({label, value}: { label: string; value: React.ReactNode }) {
    return (
        <Row style={{marginBottom: '10px'}}>
            <Column style={{width: '30%', verticalAlign: 'top', paddingRight: '12px'}}>
                <Text style={{color: theme.colors.mutedText, fontSize: '13px', fontWeight: 500, margin: 0}}>{label}</Text>
            </Column>
            <Column style={{width: '70%'}}>
                <Text style={{color: theme.colors.text, fontSize: '14px', fontWeight: 600, margin: 0}}>{value}</Text>
            </Column>
        </Row>
    );
}

export const SchedulePublishedEmail: React.FC<SchedulePublishedEmailProps> = ({
    recipientName,
    projectName,
    entryTitle,
    entryVersion,
    publishedAt,
    viewEntryUrl,
    timezone = 'UTC',
}) => {
    const formattedDate = publishedAt.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone,
        timeZoneName: 'short',
    });

    return (
        <EmailLayout
            title="Your Entry is Live"
            preview={`"${entryTitle}" is now live! Your scheduled changelog entry has been published successfully.`}
            accent={accents.success}
            footerNote="You received this because you scheduled a changelog entry for automatic publishing."
        >
            <EmailHeading>🎉 Your entry is live</EmailHeading>
            <EmailSubheading>Your scheduled changelog entry has been published</EmailSubheading>

            <EmailText>{recipientName ? `Hi ${recipientName},` : 'Hi there,'}</EmailText>
            <EmailText>
                Great news! Your scheduled changelog entry <strong>&ldquo;{entryTitle}&rdquo;</strong> has been
                automatically published and is now live for your audience.
            </EmailText>

            <Section
                style={{
                    backgroundColor: theme.colors.background,
                    border: `1px solid ${theme.colors.border}`,
                    borderRadius: '10px',
                    padding: '20px',
                    margin: '20px 0',
                }}
            >
                <DetailRow label="Title" value={entryTitle} />
                <DetailRow label="Project" value={projectName} />
                <DetailRow label="Published" value={formattedDate} />
                {entryVersion && <DetailRow label="Version" value={entryVersion} />}
            </Section>

            {viewEntryUrl && (
                <Section style={{margin: '24px 0 0'}}>
                    <EmailButton href={viewEntryUrl} accentColor={accents.success.base} fullWidth>
                        View live entry
                    </EmailButton>
                </Section>
            )}
        </EmailLayout>
    );
};

export default SchedulePublishedEmail;
