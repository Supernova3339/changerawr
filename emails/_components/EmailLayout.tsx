import * as React from 'react';
import {Body, Container, Head, Hr, Html, Img, Preview, Section, Text} from '@react-email/components';
import {accents, darkModeCss, theme, type AccentColor} from '../_lib/theme';

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

interface EmailLayoutProps {
    title: string;
    preview?: string;
    /** Accent used for the top bar and any accent-tinted blocks inside the card. Defaults to the brand color. */
    accent?: AccentColor;
    footerNote?: React.ReactNode;
    children: React.ReactNode;
}

/**
 * Shared chrome for every Changerawr email: brand header, an accent-topped
 * card, and a consistent footer. Keeps the inline styles (the light-mode
 * fallback every client renders) and the dark-mode `<style>` override in one
 * place instead of duplicated per template.
 */
export function EmailLayout({title, preview, accent = accents.brand, footerNote, children}: EmailLayoutProps) {
    return (
        <Html>
            <Head>
                <title>{title}</title>
                <style>{darkModeCss()}</style>
            </Head>
            {preview && <Preview>{preview}</Preview>}
            <Body
                data-em-bg="page"
                style={{
                    fontFamily: theme.fontFamily,
                    backgroundColor: theme.colors.background,
                    margin: 0,
                    padding: '32px 16px',
                }}
            >
                <Container style={{maxWidth: '600px', margin: '0 auto'}}>
                    {/* Card */}
                    <Section
                        data-em-bg="card"
                        style={{
                            backgroundColor: theme.colors.card,
                            borderRadius: '12px',
                            border: `1px solid ${theme.colors.border}`,
                            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)',
                            overflow: 'hidden',
                        }}
                    >
                        {/* Logo header - fixed white regardless of color scheme, since the mark
                            itself is dark-on-transparent and would disappear against a dark-mode
                            card background otherwise. Uses the wordmark-only crop (logo-email.png)
                            since the full logo's small dino glyph reads as stray specks at this size. */}
                        <Section style={{backgroundColor: '#ffffff', padding: '24px 32px', textAlign: 'center', borderBottom: `1px solid ${theme.colors.border}`}}>
                            <Img src={`${appUrl}/logo-email.png`} width="128" height="28" alt="Changerawr" style={{display: 'block', margin: '0 auto'}} />
                        </Section>
                        <Section style={{backgroundColor: accent.base, padding: '5px 0', lineHeight: '5px', fontSize: '0'}}>
                            &nbsp;
                        </Section>
                        <Section style={{padding: '32px'}}>
                            {children}
                        </Section>
                    </Section>

                    {/* Footer */}
                    {footerNote && (
                        <Section style={{textAlign: 'center', margin: '24px 0 0'}}>
                            <Text
                                data-em-text="muted"
                                style={{color: theme.colors.mutedText, fontSize: '12px', lineHeight: '18px', margin: 0}}
                            >
                                {footerNote}
                            </Text>
                        </Section>
                    )}
                </Container>
            </Body>
        </Html>
    );
}

interface AccentBlockProps {
    accent: AccentColor;
    label: React.ReactNode;
    children: React.ReactNode;
}

/** A tinted callout block (e.g. "Feedback from <admin>") that matches the given accent. */
export function AccentBlock({accent, label, children}: AccentBlockProps) {
    return (
        <div
            style={{
                backgroundColor: accent.tint,
                border: `1px solid ${accent.tintBorder}`,
                borderLeft: `4px solid ${accent.base}`,
                borderRadius: '8px',
                padding: '16px 18px',
                margin: '0 0 24px',
            }}
        >
            <Text
                style={{
                    color: accent.base,
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    margin: '0 0 8px',
                }}
            >
                {label}
            </Text>
            <Text style={{color: theme.colors.text, fontSize: '14px', lineHeight: '22px', margin: 0, whiteSpace: 'pre-wrap'}}>
                {children}
            </Text>
        </div>
    );
}

export function EmailHeading({children}: { children: React.ReactNode }) {
    return (
        <Text data-em-text="body" style={{color: theme.colors.text, fontSize: '22px', fontWeight: 700, margin: '0 0 6px', lineHeight: '28px'}}>
            {children}
        </Text>
    );
}

export function EmailSubheading({children}: { children: React.ReactNode }) {
    return (
        <Text data-em-text="muted" style={{color: theme.colors.mutedText, fontSize: '14px', margin: '0 0 24px'}}>
            {children}
        </Text>
    );
}

export function EmailText({children, muted = false, style}: { children: React.ReactNode; muted?: boolean; style?: React.CSSProperties }) {
    return (
        <Text
            data-em-text={muted ? 'muted' : 'body'}
            style={{
                color: muted ? theme.colors.mutedText : theme.colors.text,
                fontSize: muted ? '13px' : '15px',
                lineHeight: muted ? '20px' : '24px',
                margin: '0 0 16px',
                ...style,
            }}
        >
            {children}
        </Text>
    );
}

export function EmailDivider() {
    return <Hr data-em-border="default" style={{borderColor: theme.colors.border, margin: '24px 0'}} />;
}

export {accents};
