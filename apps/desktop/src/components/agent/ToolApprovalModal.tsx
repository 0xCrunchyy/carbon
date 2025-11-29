'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Shield,
  Terminal,
  FileEdit,
  Folder,
  Globe,
  Database,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { GlassModal } from '@/components/ui/GlassModal';
import { GlassButton } from '@/components/ui/GlassButton';
import { GlassPanel } from '@/components/ui/GlassPanel';
import { cn } from '@/lib/utils';
import type { ToolCall } from '@carbon/shared/types';

interface ToolApprovalModalProps {
  isOpen: boolean;
  tool: ToolCall | null;
  onApprove: (remember: boolean) => void;
  onReject: () => void;
}

// Get icon for tool type
function getToolIcon(toolName: string) {
  switch (toolName) {
    case 'bash':
    case 'execute_command':
      return Terminal;
    case 'write_file':
    case 'edit_file':
      return FileEdit;
    case 'read_file':
    case 'glob':
    case 'list_directory':
      return Folder;
    case 'web_fetch':
      return Globe;
    case 'memory_store':
    case 'memory_recall':
      return Database;
    default:
      return Shield;
  }
}

// Get risk level for tool
function getToolRiskLevel(toolName: string): 'low' | 'medium' | 'high' {
  switch (toolName) {
    case 'bash':
    case 'execute_command':
      return 'high';
    case 'write_file':
    case 'edit_file':
    case 'delete_file':
      return 'medium';
    default:
      return 'low';
  }
}

// Get risk color
function getRiskColor(risk: 'low' | 'medium' | 'high') {
  switch (risk) {
    case 'high':
      return 'text-red-400';
    case 'medium':
      return 'text-yellow-400';
    case 'low':
      return 'text-green-400';
  }
}

// Format tool arguments for display
function formatArgs(args: Record<string, unknown>): string {
  return JSON.stringify(args, null, 2);
}

export function ToolApprovalModal({
  isOpen,
  tool,
  onApprove,
  onReject,
}: ToolApprovalModalProps) {
  const [rememberChoice, setRememberChoice] = useState(false);

  if (!tool) return null;

  const Icon = getToolIcon(tool.name);
  const risk = getToolRiskLevel(tool.name);
  const riskColor = getRiskColor(risk);

  return (
    <GlassModal
      isOpen={isOpen}
      onClose={onReject}
      title="Tool Approval Required"
      description="The agent wants to perform the following action"
      size="lg"
      closeOnBackdrop={false}
      closeOnEscape={false}
      showCloseButton={false}
    >
      <div className="space-y-4">
        {/* Tool Info */}
        <GlassPanel className="p-4">
          <div className="flex items-start gap-4">
            <div
              className={cn(
                'flex-shrink-0 p-2 rounded-lg',
                risk === 'high' && 'bg-red-500/10',
                risk === 'medium' && 'bg-yellow-500/10',
                risk === 'low' && 'bg-green-500/10'
              )}
            >
              <Icon className={cn('h-6 w-6', riskColor)} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-white/95">{tool.name}</h3>
                <span
                  className={cn(
                    'text-xs px-2 py-0.5 rounded-full',
                    risk === 'high' && 'bg-red-500/20 text-red-400',
                    risk === 'medium' && 'bg-yellow-500/20 text-yellow-400',
                    risk === 'low' && 'bg-green-500/20 text-green-400'
                  )}
                >
                  {risk} risk
                </span>
              </div>
              <p className="text-sm text-white/60 mt-1">
                {tool.name === 'bash' && 'Execute a shell command'}
                {tool.name === 'write_file' && 'Create or overwrite a file'}
                {tool.name === 'edit_file' && 'Modify an existing file'}
                {tool.name === 'read_file' && 'Read file contents'}
                {tool.name === 'glob' && 'Search for files'}
                {tool.name === 'web_fetch' && 'Fetch content from a URL'}
              </p>
            </div>
          </div>
        </GlassPanel>

        {/* Arguments */}
        <div>
          <h4 className="text-sm font-medium text-white/80 mb-2">Arguments</h4>
          <pre className="bg-black/40 rounded-lg p-3 text-sm text-white/80 overflow-x-auto max-h-48 overflow-y-auto font-mono">
            {formatArgs(tool.args as Record<string, unknown>)}
          </pre>
        </div>

        {/* Risk Warning */}
        {risk === 'high' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-start gap-3 p-3 bg-red-500/10 border border-red-500/20 rounded-lg"
          >
            <AlertTriangle className="h-5 w-5 text-red-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-red-200">
              <p className="font-medium">High Risk Action</p>
              <p className="text-red-300/80 mt-1">
                This action can execute arbitrary commands on your system. Please review carefully.
              </p>
            </div>
          </motion.div>
        )}

        {/* Remember checkbox */}
        <label className="flex items-center gap-2 cursor-pointer group">
          <input
            type="checkbox"
            checked={rememberChoice}
            onChange={(e) => setRememberChoice(e.target.checked)}
            className="w-4 h-4 rounded border-white/20 bg-white/5 text-blue-500 focus:ring-blue-500/50"
          />
          <span className="text-sm text-white/60 group-hover:text-white/80 transition-colors">
            Remember this choice for this tool
          </span>
        </label>

        {/* Actions */}
        <div className="flex gap-3 pt-2">
          <GlassButton
            variant="ghost"
            className="flex-1"
            onClick={onReject}
          >
            <XCircle className="h-4 w-4 mr-2" />
            Reject
          </GlassButton>
          <GlassButton
            variant="primary"
            className="flex-1"
            onClick={() => onApprove(rememberChoice)}
          >
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Approve
          </GlassButton>
        </div>
      </div>
    </GlassModal>
  );
}
