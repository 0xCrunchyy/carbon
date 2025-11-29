'use client';

import { forwardRef, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';

export interface GlassTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  autoResize?: boolean;
  maxHeight?: number;
  minRows?: number;
}

export const GlassTextarea = forwardRef<HTMLTextAreaElement, GlassTextareaProps>(
  (
    {
      className,
      label,
      error,
      autoResize = false,
      maxHeight = 300,
      minRows = 1,
      onFocus,
      onBlur,
      value,
      onChange,
      ...props
    },
    ref
  ) => {
    const [isFocused, setIsFocused] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    // Auto-resize logic
    useEffect(() => {
      if (!autoResize || !textareaRef.current) return;

      const textarea = textareaRef.current;
      textarea.style.height = 'auto';
      const newHeight = Math.min(textarea.scrollHeight, maxHeight);
      textarea.style.height = `${newHeight}px`;
    }, [value, autoResize, maxHeight]);

    const setRefs = (element: HTMLTextAreaElement | null) => {
      textareaRef.current = element;
      if (typeof ref === 'function') {
        ref(element);
      } else if (ref) {
        ref.current = element;
      }
    };

    return (
      <div className="w-full">
        {label && (
          <label className="block text-sm font-medium text-gray-700 dark:text-white/70 mb-2">
            {label}
          </label>
        )}
        <div className="relative">
          <textarea
            ref={setRefs}
            rows={minRows}
            value={value}
            onChange={onChange}
            className={cn(
              // Base styles
              'w-full min-h-[44px]',
              'bg-gray-50 dark:bg-white/[0.03] backdrop-blur-sm',
              'border border-gray-200 dark:border-white/[0.08] rounded-xl',
              'text-gray-900 dark:text-white/90 placeholder:text-gray-400 dark:placeholder:text-white/30',
              'text-sm',
              'px-4 py-3',
              'transition-all duration-200',
              'focus:outline-none focus:border-blue-500/50',
              'focus:ring-2 focus:ring-blue-500/20',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              'resize-none',
              // Error state
              error && 'border-red-500/50 focus:border-red-500/50 focus:ring-red-500/20',
              // Focus state
              isFocused && !error && 'border-blue-500/50 shadow-glow',
              className
            )}
            style={{ maxHeight: autoResize ? maxHeight : undefined }}
            onFocus={(e) => {
              setIsFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setIsFocused(false);
              onBlur?.(e);
            }}
            {...props}
          />
        </div>
        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="mt-2 text-xs text-red-400"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    );
  }
);

GlassTextarea.displayName = 'GlassTextarea';
