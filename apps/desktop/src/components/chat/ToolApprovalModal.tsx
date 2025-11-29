'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Check,
  X,
  FileText,
  Terminal,
  GitBranch,
  FolderSearch,
  Search,
  Globe,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassPanel, GlassButton, GlassModal } from '@/components/ui';
import type { ToolCall, ToolName } from '@carbon/shared/types';

const toolIcons: Record<ToolName, React.ComponentType<{ className?: string }>> = {
  read_file: FileText,
  write_file: FileText,
  edit_file: FileText,
  glob: FolderSearch,
  grep: Search,
  bash: Terminal,
  git: GitBranch,
  web_fetch: Globe,
  ask_user: AlertTriangle,
  spawn_agent: AlertTriangle,
  memory_store: AlertTriangle,
  memory_recall: AlertTriangle,
  todo_write: AlertTriangle,
};

const toolDescriptions: Record<ToolName, string> = {
  read_file: 'Read a file from disk',
  write_file: 'Write content to a file',
  edit_file: 'Edit an existing file',
  glob: 'Search for files by pattern',
  grep: 'Search file contents',
  bash: 'Execute a shell command',
  git: 'Perform a git operation',
  web_fetch: 'Fetch content from a URL',
  ask_user: 'Ask user a question',
  spawn_agent: 'Create a sub-agent',
  memory_store: 'Store information in memory',
  memory_recall: 'Recall information from memory',
  todo_write: 'Update task list',
};

export interface ToolApprovalModalProps {
  tool: ToolCall | null;
  onApprove: (remember: boolean) => void;
  onReject: () => void;
}

export function ToolApprovalModal({
  tool,
  onApprove,
  onReject,
}: ToolApprovalModalProps) {
  const [rememberChoice, setRememberChoice] = useState(false);

  if (!tool) return null;

  const Icon = toolIcons[tool.name] || AlertTriangle;
  const description = toolDescriptions[tool.name] || tool.name;

  // Extract display info from args
  const displayInfo = getDisplayInfo(tool);

  return (
    <GlassModal
      isOpen={!!tool}
      onClose={onReject}
      title="Tool Approval Required"
      showCloseButton={false}
      closeOnBackdrop={false}
      closeOnEscape={false}
    >
      <div className="space-y-4">
        {/* Tool info */}
        <div className="flex items-start gap-4 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
          <div className="p-2 rounded-lg bg-amber-500/20">
            <Icon className="w-5 h-5 text-amber-400" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-medium text-white/90">
              {description}
            </h3>
            <p className="text-xs text-white/50 mt-1">
              Carbon wants to execute: <code className="text-amber-400">{tool.name}</code>
            </p>
          </div>
        </div>

        {/* Command/args display */}
        <div className="rounded-xl bg-black/40 border border-white/[0.06] overflow-hidden">
          <div className="px-4 py-2 bg-white/[0.02] border-b border-white/[0.06]">
            <span className="text-xs text-white/50 font-mono">{tool.name}</span>
          </div>
          <pre className="p-4 text-sm font-mono text-white/80 overflow-x-auto max-h-48">
            {displayInfo || JSON.stringify(tool.args, null, 2)}
          </pre>
        </div>

        {/* Remember choice */}
        <label className="flex items-center gap-3 cursor-pointer group">
          <input
            type="checkbox"
            checked={rememberChoice}
            onChange={(e) => setRememberChoice(e.target.checked)}
            className="sr-only"
          />
          <div
            className={cn(
              'w-5 h-5 rounded border-2 flex items-center justify-center transition-colors',
              rememberChoice
                ? 'bg-indigo-500 border-indigo-500'
                : 'border-white/30 group-hover:border-white/50'
            )}
          >
            {rememberChoice && <Check className="w-3 h-3 text-white" />}
          </div>
          <span className="text-sm text-white/70 group-hover:text-white/90">
            Don&apos;t ask again for similar commands
          </span>
        </label>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <GlassButton variant="ghost" onClick={onReject}>
            <X className="w-4 h-4" />
            Deny
          </GlassButton>
          <GlassButton
            variant="primary"
            onClick={() => onApprove(rememberChoice)}
            glow
          >
            <Check className="w-4 h-4" />
            Approve
          </GlassButton>
        </div>
      </div>
    </GlassModal>
  );
}

function getDisplayInfo(tool: ToolCall): string | null {
  const args = tool.args as Record<string, unknown>;

  switch (tool.name) {
    case 'bash':
      return args.command as string;
    case 'read_file':
    case 'write_file':
    case 'edit_file':
      return args.path as string || args.file_path as string;
    case 'git':
      const op = args.operation as string;
      const gitArgs = (args.args as string[])?.join(' ') || '';
      return `git ${op} ${gitArgs}`.trim();
    default:
      return null;
  }
}
