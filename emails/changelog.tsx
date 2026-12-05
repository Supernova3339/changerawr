import * as React from 'react';
import {Column, Link, Row, Section, Text} from '@react-email/components';
import {renderMarkdownSync} from '@/lib/services/core/markdown/useCustomExtensions';
import {EmailLayout, EmailHeading, EmailSubheading, EmailText, EmailDivider, accents} from './_components/EmailLayout';
import {personalizedGreeting, theme} from './_lib/theme';

/**
 * Sanitizes HTML to fix malformed tags (unclosed li, p, etc.)
 * This is necessary because the markdown renderer may produce non-strict HTML
 */
function sanitizeHtml(html: string): string {
    let sanitized = html.replace(/<li>([^<]*)<li>/g, '<li>$1</li><li>');
    sanitized = sanitized.replace(/<li>([^<]*)<\/li><li>/g, '<li>$1</li><li>');
    sanitized = sanitized.replace(/<li>([^<]*)<\/(ul|ol)>/g, '<li>$1</li></$2>');
    sanitized = sanitized.replace(/<p>([^<]*)<p>/g, '<p>$1</p><p>');
    sanitized = sanitized.replace(/<p>([^<]*)<\/p><p>/g, '<p>$1</p><p>');
    return sanitized;
}

interface Entry {
    id: string;
    title: string;
    content: string;
    version?: string | null;
    publishedAt?: Date | null;
    tags?: { id: string; name: string }[];
}

interface ChangelogEmailProps {
    projectName: string;
    entries: Entry[];
    isDigest?: boolean;
    unsubscribeUrl?: string;
    recipientName?: string;
    recipientEmail?: string;
    changelogUrl: string;
    customDomain?: string;
}

export const ChangelogEmail: React.FC<ChangelogEmailProps> = ({
    projectName,
    entries,
    isDigest = false,
    unsubscribeUrl,
    recipientName,
    recipientEmail,
    changelogUrl,
    customDomain,
}) => {
    const title = isDigest
        ? `${projectName} - Latest Changelog Updates`
        : `${projectName} - ${entries[0]?.title || 'Changelog Update'}`;

    const brandDomain = customDomain || changelogUrl;

    return (
        <EmailLayout
            title={title}
            preview={isDigest
                ? `Here's what's new in ${projectName}.`
                : `${entries[0]?.title || 'A new update'} just shipped in ${projectName}.`}
            accent={accents.brand}
            footerNote={(
                <>
                    You received this email because you&apos;re subscribed to changelog updates for {projectName} | {brandDomain}.
                    {unsubscribeUrl && (
                        <>
                            {' '}
                            <Link href={unsubscribeUrl} style={{color: theme.colors.mutedText, textDecoration: 'underline'}}>
                                Unsubscribe
                            </Link>
                        </>
                    )}
                </>
            )}
        >
            <EmailHeading>{projectName} changelog</EmailHeading>
            <EmailSubheading>{personalizedGreeting(recipientName, recipientEmail)}</EmailSubheading>

            <EmailText>
                {isDigest
                    ? `Here are the latest updates to ${projectName} that we wanted to share with you.`
                    : `We've just published a new update to ${projectName} that we wanted to share with you.`}
            </EmailText>

            <EmailDivider />

            {entries.map((entry, index) => (
                <Section
                    key={entry.id}
                    style={{
                        padding: '4px 0',
                        borderBottom: index < entries.length - 1 ? `1px solid ${theme.colors.border}` : 'none',
                        marginBottom: '20px',
                    }}
                >
                    <Row>
                        <Column>
                            <Text data-em-text="body" style={{color: theme.colors.text, fontSize: '18px', fontWeight: 700, margin: '0 0 8px'}}>
                                {entry.title}
                                {entry.version && (
                                    <span
                                        data-em-text="muted"
                                        style={{color: theme.colors.mutedText, fontSize: '13px', fontWeight: 500, marginLeft: '10px'}}
                                    >
                                        {entry.version}
                                    </span>
                                )}
                            </Text>

                            {entry.tags && entry.tags.length > 0 && (
                                <Row style={{marginBottom: '10px'}}>
                                    {entry.tags.map(tag => (
                                        <Text
                                            key={tag.id}
                                            style={{
                                                backgroundColor: accents.brand.tint,
                                                border: `1px solid ${accents.brand.tintBorder}`,
                                                borderRadius: '999px',
                                                color: accents.brand.base,
                                                display: 'inline-block',
                                                fontSize: '11px',
                                                fontWeight: 600,
                                                margin: '0 4px 4px 0',
                                                padding: '3px 10px',
                                            }}
                                        >
                                            {tag.name}
                                        </Text>
                                    ))}
                                </Row>
                            )}

                            <div
                                data-em-text="body"
                                style={{
                                    color: theme.colors.text,
                                    fontSize: '14px',
                                    lineHeight: '24px',
                                    margin: '10px 0',
                                }}
                                dangerouslySetInnerHTML={{
                                    __html: sanitizeHtml(renderMarkdownSync(entry.content)),
                                }}
                            />

                            {entry.publishedAt && (
                                <Text data-em-text="muted" style={{color: theme.colors.mutedText, fontSize: '12px', margin: '10px 0 0'}}>
                                    Published: {new Date(entry.publishedAt).toLocaleDateString()}
                                </Text>
                            )}
                        </Column>
                    </Row>
                </Section>
            ))}

            <EmailText muted style={{textAlign: 'center', margin: 0}}>
                Thank you for your continued interest in {projectName}.
            </EmailText>
        </EmailLayout>
    );
};

export default ChangelogEmail;
