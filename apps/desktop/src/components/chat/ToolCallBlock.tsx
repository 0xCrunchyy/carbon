'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronDown,
  Check,
  X,
  Loader2,
  FileText,
  Terminal,
  Search,
  FolderSearch,
  GitBranch,
  Globe,
  Brain,
  ListTodo,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ToolCall, ToolName, ToolStatus } from '@carbon/shared/types';

const toolIcons: Record<ToolName, React.ComponentType<{ className?: string }>> = {
  read_file: FileText,
  write_file: FileText,
  edit_file: FileText,
  glob: FolderSearch,
  grep: Search,
  bash: Terminal,
  git: GitBranch,
  web_fetch: Globe,
  ask_user: HelpCircle,
  spawn_agent: Sparkles,
  memory_store: Brain,
  memory_recall: Brain,
  todo_write: ListTodo,
};

const toolLabels: Record<ToolName, string> = {
  read_file: 'Reading file',
  write_file: 'Writing file',
  edit_file: 'Editing file',
  glob: 'Searching files',
  grep: 'Searching content',
  bash: 'Running command',
  git: 'Git operation',
  web_fetch: 'Fetching URL',
  ask_user: 'Asking user',
  spawn_agent: 'Spawning agent',
  memory_store: 'Storing memory',
  memory_recall: 'Recalling memory',
  todo_write: 'Updating todos',
};

const statusColors: Record<ToolStatus, string> = {
  pending: 'text-white/40',
  running: 'text-amber-400',
  success: 'text-emerald-400',
  error: 'text-red-400',
  cancelled: 'text-white/40',
};

export interface ToolCallBlockProps {
  tool: ToolCall;
  defaultExpanded?: boolean;
}

export function ToolCallBlock({ tool, defaultExpanded = false }: ToolCallBlockProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const Icon = toolIcons[tool.name] || Terminal;
  const label = toolLabels[tool.name] || tool.name;
  const statusColor = statusColors[tool.status];

  // Extract display info from args
  const displayInfo = getDisplayInfo(tool);

  return (
    <motion.div
      className="mt-3 rounded-xl bg-black/20 border border-white/[0.06] overflow-hidden"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/[0.02] transition-colors"
      >
        <div
          className={cn(
            'p-1.5 rounded-lg',
            tool.status === 'running' && 'bg-amber-500/20',
            tool.status === 'success' && 'bg-emerald-500/20',
            tool.status === 'error' && 'bg-red-500/20',
            tool.status === 'pending' && 'bg-white/10',
            tool.status === 'cancelled' && 'bg-white/10'
          )}
        >
          {tool.status === 'running' ? (
            <Loader2 className={cn('w-4 h-4 animate-spin', statusColor)} />
          ) : (
            <Icon className={cn('w-4 h-4', statusColor)} />
          )}
        </div>

        <span className="text-sm font-medium text-white/80">{label}</span>

        <span className="text-xs text-white/40 font-mono truncate flex-1 text-left">
          {displayInfo}
        </span>

        {tool.status === 'success' && (
          <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />
        )}
        {tool.status === 'error' && (
          <X className="w-4 h-4 text-red-400 flex-shrink-0" />
        )}

        <motion.div
          animate={{ rotate: expanded ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="w-4 h-4 text-white/40" />
        </motion.div>
      </button>

      {/* Expanded content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="border-t border-white/[0.06]"
          >
            {/* Args */}
            {Object.keys(tool.args).length > 0 && (
              <div className="px-4 py-3 border-b border-white/[0.04]">
                <p className="text-xs font-medium text-white/40 mb-2">Arguments</p>
                <pre className="text-xs font-mono text-white/60 overflow-x-auto">
                  {JSON.stringify(tool.args, null, 2)}
                </pre>
              </div>
            )}

            {/* Result */}
            {tool.result !== undefined && (
              <div className="px-4 py-3">
                <p className="text-xs font-medium text-white/40 mb-2">Result</p>
                <pre className="text-xs font-mono text-white/60 overflow-x-auto max-h-64">
                  {typeof tool.result === 'string'
                    ? tool.result
                    : JSON.stringify(tool.result, null, 2)}
                </pre>
              </div>
            )}

            {/* Error */}
            {tool.error && (
              <div className="px-4 py-3 bg-red-500/5">
                <p className="text-xs font-medium text-red-400 mb-2">Error</p>
                <pre className="text-xs font-mono text-red-400/80 overflow-x-auto">
                  {tool.error}
                </pre>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function getDisplayInfo(tool: ToolCall): string {
  const args = tool.args as Record<string, unknown>;

  switch (tool.name) {
    case 'read_file':
    case 'write_file':
    case 'edit_file':
      return (args.path as string) || (args.file_path as string) || '';
    case 'bash':
      return (args.command as string) || '';
    case 'glob':
      return (args.pattern as string) || '';
    case 'grep':
      return (args.pattern as string) || '';
    case 'git':
      return (args.command as string) || (args.operation as string) || '';
    case 'web_fetch':
      return (args.url as string) || '';
    default:
      return '';
  }
}
