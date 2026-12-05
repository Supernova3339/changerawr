/**
 * Shared design tokens for all transactional/notification emails.
 *
 * Inline styles are the source of truth (the only thing every email client
 * reliably honors) - `darkModeCss` is a best-effort progressive enhancement
 * for clients that do support `@media (prefers-color-scheme: dark)` inside a
 * `<style>` block (Apple Mail, iOS/iPadOS Mail, Outlook.com web, some Android
 * clients). Clients that ignore it just keep the light-mode inline styles.
 */
export const theme = {
    colors: {
        brand: '#0891b2',
        brandDark: '#22d3ee',
        text: '#1e293b',
        mutedText: '#64748b',
        background: '#f1f5f9',
        card: '#ffffff',
        border: '#e2e8f0',
        buttonText: '#ffffff',
    },
    dark: {
        text: '#e2e8f0',
        mutedText: '#94a3b8',
        background: '#0f172a',
        card: '#1e293b',
        border: '#334155',
    },
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
} as const;

export type AccentColor = {
    base: string;
    dark: string;
    tint: string;
    tintDark: string;
    tintBorder: string;
    tintBorderDark: string;
};

export const accents = {
    brand: { base: '#0891b2', dark: '#22d3ee', tint: '#ecfeff', tintDark: '#083344', tintBorder: '#a5f3fc', tintBorderDark: '#0e7490' },
    success: { base: '#16a34a', dark: '#4ade80', tint: '#f0fdf4', tintDark: '#052e16', tintBorder: '#bbf7d0', tintBorderDark: '#166534' },
    warning: { base: '#d97706', dark: '#fbbf24', tint: '#fffbeb', tintDark: '#451a03', tintBorder: '#fcd34d', tintBorderDark: '#92400e' },
    danger: { base: '#dc2626', dark: '#f87171', tint: '#fef2f2', tintDark: '#450a0a', tintBorder: '#fecaca', tintBorderDark: '#991b1b' },
    neutral: { base: '#475569', dark: '#cbd5e1', tint: '#f8fafc', tintDark: '#1e293b', tintBorder: '#e2e8f0', tintBorderDark: '#334155' },
} satisfies Record<string, AccentColor>;

/**
 * Builds the `<style>` block body for the dark-mode progressive enhancement.
 * Elements opt in by carrying the matching `data-em-*` attribute alongside
 * their light-mode inline style.
 */
export function darkModeCss(): string {
    const { dark } = theme;
    return `
@media (prefers-color-scheme: dark) {
  [data-em-bg="page"] { background-color: ${dark.background} !important; }
  [data-em-bg="card"] { background-color: ${dark.card} !important; }
  [data-em-border="default"] { border-color: ${dark.border} !important; }
  [data-em-text="body"] { color: ${dark.text} !important; }
  [data-em-text="muted"] { color: ${dark.mutedText} !important; }
}
`;
}

/** Greets a recipient by name, falling back to a capitalized guess from their email's local part. */
export function personalizedGreeting(recipientName?: string | null, recipientEmail?: string | null): string {
    if (recipientName) {
        return `Hi ${recipientName},`;
    }
    if (recipientEmail) {
        const localPart = recipientEmail.split('@')[0]?.split('.')[0] ?? '';
        if (localPart) {
            return `Hi ${localPart.charAt(0).toUpperCase()}${localPart.slice(1)},`;
        }
    }
    return 'Hi there,';
}
