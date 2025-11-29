'use client';

import { forwardRef } from 'react';
import { motion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface GlassButtonProps extends HTMLMotionProps<'button'> {
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  glow?: boolean;
  loading?: boolean;
}

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  (
    {
      children,
      className,
      variant = 'default',
      size = 'md',
      glow = false,
      loading = false,
      disabled,
      ...props
    },
    ref
  ) => {
    const variantStyles = {
      default: cn(
        'bg-black/[0.05] dark:bg-white/[0.05] border-black/[0.08] dark:border-white/[0.08]',
        'hover:bg-black/[0.08] dark:hover:bg-white/[0.08] hover:border-black/[0.12] dark:hover:border-white/[0.12]',
        'text-black/90 dark:text-white/90'
      ),
      primary: cn(
        'bg-gradient-to-r from-blue-500 to-sky-500',
        'border-transparent',
        'hover:from-blue-400 hover:to-sky-400',
        'text-white font-medium',
        'shadow-[0_4px_15px_rgba(59,130,246,0.4)]',
        'hover:shadow-[0_8px_25px_rgba(59,130,246,0.5)]'
      ),
      ghost: cn(
        'bg-transparent border-transparent',
        'hover:bg-black/[0.05] dark:hover:bg-white/[0.05]',
        'text-black/70 dark:text-white/70 hover:text-black/90 dark:hover:text-white/90'
      ),
      danger: cn(
        'bg-red-500/10 border-red-500/20',
        'hover:bg-red-500/20 hover:border-red-500/30',
        'text-red-500 dark:text-red-400'
      ),
    };

    const sizeStyles = {
      sm: 'h-8 px-3 text-xs rounded-lg',
      md: 'h-10 px-4 text-sm rounded-xl',
      lg: 'h-12 px-6 text-base rounded-xl',
      icon: 'h-10 w-10 rounded-xl',
    };

    return (
      <motion.button
        ref={ref}
        className={cn(
          // Base styles
          'inline-flex items-center justify-center gap-2',
          'border backdrop-blur-sm',
          'font-medium',
          'transition-all duration-200',
          'focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:ring-offset-0',
          'disabled:opacity-50 disabled:pointer-events-none',
          // Variant
          variantStyles[variant],
          // Size
          sizeStyles[size],
          // Glow
          glow && variant === 'primary' && 'glow-button',
          className
        )}
        disabled={disabled || loading}
        whileHover={{ scale: disabled || loading ? 1 : 1.02 }}
        whileTap={{ scale: disabled || loading ? 1 : 0.98 }}
        {...props}
      >
        {loading ? (
          <>
            <motion.span
              className="h-4 w-4 border-2 border-current border-t-transparent rounded-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            />
            <span>Loading...</span>
          </>
        ) : (
          children
        )}
      </motion.button>
    );
  }
);

GlassButton.displayName = 'GlassButton';
