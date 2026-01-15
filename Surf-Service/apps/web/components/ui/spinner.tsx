import React from 'react';
import { cn } from '@surf/ui/lib/utils';

interface SpinnerProps extends React.ComponentProps<'div'> {
    size?: number;
    invert?: boolean;
    disabled?: boolean;
    color?: string;
}

export function Spinner({ size = 16, invert, disabled, color, className, ...props }: SpinnerProps) {
    if (disabled) return null;

    const sizePx = `${size}px`;
    const barWidth = `${(size * 0.2).toFixed(2)}px`;
    const barHeight = `${(size * 0.075).toFixed(2)}px`;
    const bgColor = color ?? (invert ? 'var(--background)' : 'var(--foreground)');

    return (
        <div className={cn('relative', className)} style={{ width: sizePx, height: sizePx }} {...props}>
            {[...Array(5)].map((_, i) => (
                <div
                    key={i}
                    className="absolute inset-0 flex animate-spin justify-center"
                    style={{
                        animationDelay: `${i * 100}ms`,
                    }}
                >
                    <div
                        style={{
                            backgroundColor: bgColor,
                            width: barWidth,
                            height: barHeight,
                            borderRadius: '9999px',
                        }}
                    />
                </div>
            ))}
        </div>
    );
}
