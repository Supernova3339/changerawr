import * as React from 'react';
import {Button} from '@react-email/components';
import {theme} from '../_lib/theme';

interface EmailButtonProps {
    href: string;
    children: React.ReactNode;
    variant?: 'primary' | 'secondary';
    accentColor?: string;
    fullWidth?: boolean;
}

export function EmailButton({href, children, variant = 'primary', accentColor = theme.colors.brand, fullWidth = false}: EmailButtonProps) {
    const isPrimary = variant === 'primary';
    return (
        <Button
            href={href}
            style={{
                backgroundColor: isPrimary ? accentColor : '#f1f5f9',
                color: isPrimary ? theme.colors.buttonText : theme.colors.text,
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: 600,
                textDecoration: 'none',
                textAlign: 'center',
                display: fullWidth ? 'block' : 'inline-block',
                width: fullWidth ? '100%' : undefined,
                boxSizing: 'border-box',
                padding: '12px 24px',
                marginRight: isPrimary ? undefined : 0,
            }}
        >
            {children}
        </Button>
    );
}
