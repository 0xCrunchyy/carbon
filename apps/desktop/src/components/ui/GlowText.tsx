'use client';

import { cn } from '@/lib/utils';

export interface GlowTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  as?: 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'p';
  gradient?: boolean;
  glow?: boolean;
}

export function GlowText({
  children,
  className,
  as: Component = 'span',
  gradient = false,
  glow = false,
  ...props
}: GlowTextProps) {
  return (
    <Component
      className={cn(
        gradient && [
          'bg-gradient-to-r from-blue-400 via-sky-400 to-cyan-400',
          'bg-clip-text text-transparent',
        ],
        glow && 'text-glow',
        className
      )}
      {...props}
    >
      {children}
    </Component>
  );
}
