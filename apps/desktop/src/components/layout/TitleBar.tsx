'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Minus, Square, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TitleBarProps {
  title?: string;
  showTrafficLights?: boolean;
}

export function TitleBar({ title = 'Carbon', showTrafficLights = true }: TitleBarProps) {
  const [isMac, setIsMac] = useState<boolean | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // In Tauri, we can check the platform
    setIsMac(navigator.platform.toLowerCase().includes('mac'));
    setMounted(true);
  }, []);

  const handleClose = useCallback(async () => {
    // Call Tauri window close command
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().close();
    } catch {
      // Fallback for non-Tauri environment (development)
      window.close();
    }
  }, []);

  const handleMinimize = useCallback(async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().minimize();
    } catch {
      // No fallback for minimize in browser
    }
  }, []);

  const handleMaximize = useCallback(async () => {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      const win = getCurrentWindow();
      const isMaximized = await win.isMaximized();
      if (isMaximized) {
        await win.unmaximize();
      } else {
        await win.maximize();
      }
    } catch {
      // No fallback for maximize in browser
    }
  }, []);

  // Use consistent padding during SSR to avoid hydration mismatch
  const showMacLayout = mounted ? isMac : true;

  return (
    <header
      data-tauri-drag-region
      className={cn(
        'h-12 flex items-center justify-between',
        'bg-white/95 dark:bg-carbon-bg-primary/80 backdrop-blur-xl',
        'border-b border-gray-200 dark:border-white/[0.06]',
        'select-none cursor-default',
        showMacLayout ? 'pl-20 pr-4' : 'px-4'
      )}
    >
      {/* macOS traffic lights are rendered natively by the system when using overlay title bar */}
      {/* Title bar is now just a draggable area - logo/title moved to sidebar */}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Windows controls - only show after mount to avoid hydration mismatch */}
      {mounted && !isMac && (
        <div className="flex items-center -mr-2" data-no-drag>
          <button
            onClick={handleMinimize}
            className="h-8 w-12 flex items-center justify-center text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/80 hover:bg-gray-100 dark:hover:bg-white/[0.05] transition-colors"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            onClick={handleMaximize}
            className="h-8 w-12 flex items-center justify-center text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/80 hover:bg-gray-100 dark:hover:bg-white/[0.05] transition-colors"
          >
            <Square className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={handleClose}
            className="h-8 w-12 flex items-center justify-center text-gray-500 dark:text-white/50 hover:text-white hover:bg-red-500 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

    </header>
  );
}
