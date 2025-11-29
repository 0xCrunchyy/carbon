'use client';

import { cn } from '@/lib/utils';

export interface MainAreaProps {
  children: React.ReactNode;
  className?: string;
}

export function MainArea({ children, className }: MainAreaProps) {
  return (
    <main
      className={cn(
        'flex-1 flex flex-col',
        'bg-transparent',
        'overflow-hidden',
        className
      )}
    >
      {children}
    </main>
  );
}
