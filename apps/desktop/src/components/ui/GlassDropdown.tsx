'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface DropdownOption<T = string> {
  value: T;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

export interface GlassDropdownProps<T = string> {
  options: DropdownOption<T>[];
  value?: T;
  onChange: (value: T) => void;
  placeholder?: string;
  label?: string;
  className?: string;
  disabled?: boolean;
}

export function GlassDropdown<T = string>({
  options,
  value,
  onChange,
  placeholder = 'Select...',
  label,
  className,
  disabled = false,
}: GlassDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (option: DropdownOption<T>) => {
    if (option.disabled) return;
    onChange(option.value);
    setIsOpen(false);
  };

  return (
    <div className={cn('relative', className)} ref={containerRef}>
      {label && (
        <label className="block text-sm font-medium text-black/70 dark:text-white/70 mb-2">
          {label}
        </label>
      )}

      {/* Trigger */}
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={cn(
          'w-full h-11 px-4',
          'flex items-center justify-between gap-2',
          'bg-black/[0.03] dark:bg-white/[0.03] backdrop-blur-sm',
          'border border-black/[0.08] dark:border-white/[0.08] rounded-xl',
          'text-sm text-left',
          'transition-all duration-200',
          'focus:outline-none focus:border-blue-500/50',
          'focus:ring-2 focus:ring-blue-500/20',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          isOpen && 'border-blue-500/50 ring-2 ring-blue-500/20'
        )}
      >
        <span className={cn(selectedOption ? 'text-black/90 dark:text-white/90' : 'text-black/40 dark:text-white/40')}>
          {selectedOption?.label || placeholder}
        </span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="h-4 w-4 text-black/40 dark:text-white/40" />
        </motion.div>
      </button>

      {/* Dropdown menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'absolute z-50 w-full bottom-full mb-2',
              'bg-white dark:bg-gray-900 backdrop-blur-xl',
              'border border-gray-200 dark:border-white/[0.08] rounded-xl',
              'shadow-xl shadow-gray-200/50 dark:shadow-black/40',
              'overflow-hidden'
            )}
          >
            <div className="max-h-64 overflow-y-auto py-1">
              {options.map((option, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => handleSelect(option)}
                  disabled={option.disabled}
                  className={cn(
                    'w-full px-4 py-2.5',
                    'flex items-center gap-3',
                    'text-sm text-left',
                    'transition-colors duration-150',
                    'hover:bg-black/[0.05] dark:hover:bg-white/[0.05]',
                    option.value === value && 'bg-blue-500/10',
                    option.disabled && 'opacity-50 cursor-not-allowed'
                  )}
                >
                  {option.icon && (
                    <span className="text-black/50 dark:text-white/50">{option.icon}</span>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-black/90 dark:text-white/90 truncate">{option.label}</div>
                    {option.description && (
                      <div className="text-xs text-black/40 dark:text-white/40 truncate">
                        {option.description}
                      </div>
                    )}
                  </div>
                  {option.value === value && (
                    <Check className="h-4 w-4 text-blue-500 dark:text-blue-400 flex-shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
