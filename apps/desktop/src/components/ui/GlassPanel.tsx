'use client';

import { forwardRef, type ReactNode } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';
import { smoothTransition } from '@/lib/animations';

export interface GlassPanelProps extends Omit<HTMLMotionProps<'div'>, 'children'> {
  children?: ReactNode;
  hover?: boolean;
  glow?: boolean;
  variant?: 'default' | 'solid' | 'accent';
  animate?: boolean;
}

export const GlassPanel = forwardRef<HTMLDivElement, GlassPanelProps>(
  (
    {
      children,
      className,
      hover = true,
      glow = false,
      variant = 'default',
      animate = true,
      ...props
    },
    ref
  ) => {
    const variantStyles = {
      default: 'bg-white/[0.03] border-white/[0.08]',
      solid: 'bg-carbon-bg-secondary border-white/[0.06]',
      accent: 'bg-blue-500/10 border-blue-500/20',
    };

    const content = (
      <div
        ref={ref as React.Ref<HTMLDivElement>}
        className={cn(
          // Base glass styles
          'backdrop-blur-xl',
          'border rounded-2xl',
          'shadow-glass',
          'relative overflow-hidden',
          // Variant
          variantStyles[variant],
          // Inner highlight
          'before:absolute before:inset-0 before:rounded-2xl',
          'before:bg-gradient-to-b before:from-white/[0.05] before:to-transparent',
          'before:pointer-events-none',
          // Hover state
          hover && 'transition-all duration-300',
          hover && 'hover:bg-white/[0.05] hover:border-white/[0.12]',
          // Glow effect
          glow && 'shadow-glow',
          className
        )}
        {...(props as React.HTMLAttributes<HTMLDivElement>)}
      >
        {children}
      </div>
    );

    if (!animate) return content;

    return (
      <motion.div
        ref={ref}
        className={cn(
          // Base glass styles
          'backdrop-blur-xl',
          'border rounded-2xl',
          'shadow-glass',
          'relative overflow-hidden',
          // Variant
          variantStyles[variant],
          // Inner highlight
          'before:absolute before:inset-0 before:rounded-2xl',
          'before:bg-gradient-to-b before:from-white/[0.05] before:to-transparent',
          'before:pointer-events-none',
          // Hover state
          hover && 'transition-all duration-300',
          hover && 'hover:bg-white/[0.05] hover:border-white/[0.12]',
          // Glow effect
          glow && 'shadow-glow',
          className
        )}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={smoothTransition}
        {...props}
      >
        {children}
      </motion.div>
    );
  }
);

GlassPanel.displayName = 'GlassPanel';
