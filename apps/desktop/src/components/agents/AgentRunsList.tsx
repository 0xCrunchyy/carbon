'use client';

import { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  History,
  Play,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  StopCircle,
  ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAgentsStore, selectAgentRuns } from '@/stores/agentsStore';
import type { AgentRun, AgentRunStatus } from '@carbon/shared/types';

const statusConfig: Record<
  AgentRunStatus,
  { icon: React.ComponentType<{ className?: string }>; color: string; label: string }
> = {
  pending: { icon: Clock, color: 'text-yellow-400', label: 'Pending' },
  running: { icon: Play, color: 'text-blue-400', label: 'Running' },
  completed: { icon: CheckCircle, color: 'text-green-400', label: 'Completed' },
  failed: { icon: XCircle, color: 'text-red-400', label: 'Failed' },
  cancelled: { icon: StopCircle, color: 'text-gray-400', label: 'Cancelled' },
  awaiting_approval: { icon: AlertCircle, color: 'text-orange-400', label: 'Awaiting Approval' },
};

interface AgentRunsListProps {
  agentId?: string;
  onSelectRun: (runId: string) => void;
}

export function AgentRunsList({ agentId, onSelectRun }: AgentRunsListProps) {
  const runs = useAgentsStore((state) => selectAgentRuns(state, agentId));
  const { activeRunId, isLoadingRuns } = useAgentsStore();

  // Group runs by date
  const groupedRuns = useMemo(() => {
    const groups: Record<string, AgentRun[]> = {};

    runs.forEach((run) => {
      const date = new Date(run.createdAt);
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      let key: string;
      if (date.toDateString() === today.toDateString()) {
        key = 'Today';
      } else if (date.toDateString() === yesterday.toDateString()) {
        key = 'Yesterday';
      } else {
        key = date.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined,
        });
      }

      if (!groups[key]) groups[key] = [];
      groups[key].push(run);
    });

    return groups;
  }, [runs]);

  if (isLoadingRuns) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="w-6 h-6 border-2 border-white/20 border-t-white/60 rounded-full animate-spin" />
      </div>
    );
  }

  if (runs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-32 text-center">
        <History className="w-10 h-10 text-white/20 mb-3" />
        <p className="text-sm text-white/50">No runs yet</p>
        <p className="text-xs text-white/30 mt-1">
          Run an agent to see execution history
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {Object.entries(groupedRuns).map(([date, dateRuns]) => (
        <div key={date}>
          <h3 className="text-xs font-medium text-white/40 uppercase tracking-wider mb-3 px-4">
            {date}
          </h3>
          <div className="space-y-1">
            <AnimatePresence mode="popLayout">
              {dateRuns.map((run) => (
                <RunItem
                  key={run.id}
                  run={run}
                  isActive={activeRunId === run.id}
                  onClick={() => onSelectRun(run.id)}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      ))}
    </div>
  );
}

interface RunItemProps {
  run: AgentRun;
  isActive: boolean;
  onClick: () => void;
}

function RunItem({ run, isActive, onClick }: RunItemProps) {
  const config = statusConfig[run.status];
  const StatusIcon = config.icon;

  const duration = useMemo(() => {
    if (run.durationMs) {
      const seconds = Math.round(run.durationMs / 1000);
      if (seconds < 60) return `${seconds}s`;
      const minutes = Math.floor(seconds / 60);
      const remainingSeconds = seconds % 60;
      return `${minutes}m ${remainingSeconds}s`;
    }
    if (run.startedAt && !run.completedAt) {
      return 'Running...';
    }
    return null;
  }, [run.durationMs, run.startedAt, run.completedAt]);

  return (
    <motion.button
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 10 }}
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-3 px-4 py-3',
        'text-left transition-colors',
        isActive
          ? 'bg-white/[0.06]'
          : 'hover:bg-white/[0.03]'
      )}
    >
      {/* Agent icon */}
      <div
        className="w-8 h-8 rounded-lg flex items-center justify-center text-sm"
        style={{ backgroundColor: `${run.agentColor || '#3B82F6'}20` }}
      >
        {run.agentIcon || '🤖'}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm text-white/80 truncate">
            {run.agentName || 'Agent'}
          </span>
          <StatusIcon
            className={cn('w-3.5 h-3.5 flex-shrink-0', config.color)}
          />
        </div>
        <p className="text-xs text-white/40 truncate mt-0.5">
          {run.prompt}
        </p>
      </div>

      {/* Meta */}
      <div className="flex-shrink-0 text-right">
        <p className="text-xs text-white/40">
          {new Date(run.createdAt).toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
        {duration && (
          <p className="text-xs text-white/30 mt-0.5">{duration}</p>
        )}
      </div>

      <ChevronRight className="w-4 h-4 text-white/20" />
    </motion.button>
  );
}
