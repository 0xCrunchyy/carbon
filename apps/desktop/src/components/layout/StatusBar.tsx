'use client';

import { motion } from 'framer-motion';
import { Zap, Brain, CircleDot, Wifi, WifiOff } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatCost, formatTokens } from '@/lib/utils';
import { GlassTooltip, GlassBadge } from '@/components/ui';

export interface StatusBarProps {
  model?: string;
  tokensUsed?: number;
  costUsd?: number;
  agentStatus?: 'idle' | 'thinking' | 'executing' | 'waiting' | 'error';
  isOnline?: boolean;
}

const statusColors = {
  idle: 'text-gray-400 dark:text-white/40',
  thinking: 'text-blue-500 dark:text-blue-400',
  executing: 'text-amber-500 dark:text-amber-400',
  waiting: 'text-cyan-500 dark:text-cyan-400',
  error: 'text-red-500 dark:text-red-400',
};

const statusLabels = {
  idle: 'Ready',
  thinking: 'Thinking...',
  executing: 'Executing...',
  waiting: 'Waiting for input',
  error: 'Error occurred',
};

export function StatusBar({
  model = 'Claude 3.5 Sonnet',
  tokensUsed = 0,
  costUsd = 0,
  agentStatus = 'idle',
  isOnline = true,
}: StatusBarProps) {
  return (
    <footer
      className={cn(
        'h-8 flex items-center justify-between px-4',
        'bg-white/95 dark:bg-carbon-bg-primary/60 backdrop-blur-xl',
        'border-t border-gray-200 dark:border-white/[0.06]',
        'text-xs'
      )}
    >
      {/* Left side */}
      <div className="flex items-center gap-4">
        {/* Agent status */}
        <GlassTooltip content={statusLabels[agentStatus]} side="top">
          <div className="flex items-center gap-1.5">
            <motion.div
              className={cn('w-2 h-2 rounded-full', statusColors[agentStatus])}
              animate={
                agentStatus === 'thinking' || agentStatus === 'executing'
                  ? { opacity: [1, 0.4, 1] }
                  : {}
              }
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              style={{
                backgroundColor:
                  agentStatus === 'idle'
                    ? 'rgba(255,255,255,0.4)'
                    : agentStatus === 'thinking'
                    ? '#3b82f6'
                    : agentStatus === 'executing'
                    ? '#fbbf24'
                    : agentStatus === 'waiting'
                    ? '#06b6d4'
                    : '#f87171',
              }}
            />
            <span className={statusColors[agentStatus]}>
              {statusLabels[agentStatus]}
            </span>
          </div>
        </GlassTooltip>

        {/* Model */}
        <GlassTooltip content="Current model" side="top">
          <div className="flex items-center gap-1.5 text-gray-600 dark:text-white/50">
            <CircleDot className="w-3 h-3" />
            <span>{model}</span>
          </div>
        </GlassTooltip>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-4">
        {/* Connection status */}
        <GlassTooltip content={isOnline ? 'Connected' : 'Offline'} side="top">
          {isOnline ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-red-400" />
          )}
        </GlassTooltip>

        {/* Tokens used */}
        <GlassTooltip content="Tokens used this session" side="top">
          <div className="flex items-center gap-1.5 text-gray-600 dark:text-white/50">
            <Brain className="w-3 h-3" />
            <span>{formatTokens(tokensUsed)}</span>
          </div>
        </GlassTooltip>

        {/* Cost */}
        <GlassTooltip content="Estimated cost this session" side="top">
          <div className="flex items-center gap-1.5 text-gray-600 dark:text-white/50">
            <Zap className="w-3 h-3" />
            <span>{formatCost(costUsd)}</span>
          </div>
        </GlassTooltip>
      </div>
    </footer>
  );
}
