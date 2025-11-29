'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  Edit2,
  Calendar,
  Copy,
  Trash2,
  ChevronDown,
  ChevronRight,
  Settings,
  Code,
  Shield,
  Clock,
  History,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassTextarea } from '@/components/ui';
import { useAgentsStore, selectSelectedAgent, selectAgentRuns, selectAgentSchedules } from '@/stores/agentsStore';
import { AGENT_PROVIDER_LABELS } from '@carbon/shared/types';

interface AgentDetailProps {
  onRun: (prompt: string) => void;
  onEdit: () => void;
  onSchedule: () => void;
  onViewRuns: () => void;
}

export function AgentDetail({ onRun, onEdit, onSchedule, onViewRuns }: AgentDetailProps) {
  const agent = useAgentsStore(selectSelectedAgent);
  const runs = useAgentsStore((state) => selectAgentRuns(state, agent?.id));
  const schedules = useAgentsStore((state) => selectAgentSchedules(state, agent?.id));
  const { duplicateAgent, deleteAgent, selectAgent } = useAgentsStore();

  const [prompt, setPrompt] = useState('');
  const [expandedSections, setExpandedSections] = useState<string[]>(['config']);

  if (!agent) {
    return (
      <div className="flex-1 flex items-center justify-center text-white/40">
        <div className="text-center">
          <Settings className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p className="text-sm">Select an agent to view details</p>
        </div>
      </div>
    );
  }

  const toggleSection = (section: string) => {
    setExpandedSections((prev) =>
      prev.includes(section) ? prev.filter((s) => s !== section) : [...prev, section]
    );
  };

  const handleRun = () => {
    if (prompt.trim()) {
      onRun(prompt);
      setPrompt('');
    }
  };

  const handleDuplicate = async () => {
    try {
      const newId = await duplicateAgent(agent.id);
      selectAgent(newId);
    } catch (error) {
      console.error('Failed to duplicate:', error);
    }
  };

  const handleDelete = async () => {
    if (agent.isTemplate) return;
    try {
      await deleteAgent(agent.id);
    } catch (error) {
      console.error('Failed to delete:', error);
    }
  };

  const recentRuns = runs.slice(0, 3);
  const activeSchedules = schedules.filter((s) => s.enabled);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex-1 flex flex-col overflow-hidden border-l border-white/[0.06]"
    >
      {/* Header */}
      <div className="flex-shrink-0 p-4 border-b border-white/[0.06]">
        <div className="flex items-start gap-4">
          {/* Icon */}
          <div
            className="w-14 h-14 rounded-xl flex items-center justify-center text-2xl"
            style={{ backgroundColor: `${agent.color}20` }}
          >
            {agent.icon || '🤖'}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-semibold text-white/90 truncate">
                {agent.name}
              </h2>
              {agent.isTemplate && (
                <span className="px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 text-xs">
                  Template
                </span>
              )}
            </div>
            <p className="text-sm text-white/50 mt-0.5">
              {AGENT_PROVIDER_LABELS[agent.provider]}
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <GlassButton variant="ghost" size="sm" onClick={onEdit}>
              <Edit2 className="w-4 h-4" />
            </GlassButton>
            <GlassButton variant="ghost" size="sm" onClick={onSchedule}>
              <Calendar className="w-4 h-4" />
            </GlassButton>
            <GlassButton variant="ghost" size="sm" onClick={handleDuplicate}>
              <Copy className="w-4 h-4" />
            </GlassButton>
            {!agent.isTemplate && (
              <GlassButton variant="ghost" size="sm" onClick={handleDelete}>
                <Trash2 className="w-4 h-4 text-red-400" />
              </GlassButton>
            )}
          </div>
        </div>

        {agent.description && (
          <p className="text-sm text-white/60 mt-3">{agent.description}</p>
        )}
      </div>

      {/* Run prompt */}
      <div className="flex-shrink-0 p-4 border-b border-white/[0.06] bg-white/[0.01]">
        <label className="block text-xs font-medium text-white/50 mb-2">
          Run with prompt
        </label>
        <div className="flex gap-2">
          <GlassTextarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Enter a task for this agent..."
            className="flex-1 min-h-[80px] resize-none"
          />
        </div>
        <div className="flex justify-end mt-2">
          <GlassButton
            variant="primary"
            onClick={handleRun}
            disabled={!prompt.trim()}
          >
            <Play className="w-4 h-4" />
            Run Agent
          </GlassButton>
        </div>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto">
        {/* Recent runs */}
        {recentRuns.length > 0 && (
          <div className="p-4 border-b border-white/[0.06]">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-white/40" />
                <span className="text-sm font-medium text-white/70">Recent Runs</span>
              </div>
              <button
                onClick={onViewRuns}
                className="text-xs text-blue-400 hover:text-blue-300"
              >
                View all
              </button>
            </div>
            <div className="space-y-2">
              {recentRuns.map((run) => (
                <div
                  key={run.id}
                  className={cn(
                    'p-3 rounded-lg bg-white/[0.02] border border-white/[0.06]',
                    'flex items-center gap-3'
                  )}
                >
                  <div
                    className={cn(
                      'w-2 h-2 rounded-full',
                      run.status === 'completed' && 'bg-green-500',
                      run.status === 'running' && 'bg-blue-500 animate-pulse',
                      run.status === 'failed' && 'bg-red-500',
                      run.status === 'cancelled' && 'bg-gray-500',
                      run.status === 'pending' && 'bg-yellow-500',
                      run.status === 'awaiting_approval' && 'bg-orange-500'
                    )}
                  />
                  <p className="flex-1 text-sm text-white/70 truncate">{run.prompt}</p>
                  <span className="text-xs text-white/40">
                    {new Date(run.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active schedules */}
        {activeSchedules.length > 0 && (
          <div className="p-4 border-b border-white/[0.06]">
            <div className="flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4 text-white/40" />
              <span className="text-sm font-medium text-white/70">
                Active Schedules ({activeSchedules.length})
              </span>
            </div>
            <div className="space-y-2">
              {activeSchedules.map((schedule) => (
                <div
                  key={schedule.id}
                  className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-white/70">{schedule.name}</span>
                    <span className="text-xs text-white/40 font-mono">
                      {schedule.cronExpression}
                    </span>
                  </div>
                  {schedule.nextRunAt && (
                    <p className="text-xs text-white/40 mt-1">
                      Next run: {new Date(schedule.nextRunAt).toLocaleString()}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Configuration section */}
        <CollapsibleSection
          title="Configuration"
          icon={Settings}
          isExpanded={expandedSections.includes('config')}
          onToggle={() => toggleSection('config')}
        >
          <div className="space-y-3">
            {agent.modelName && (
              <ConfigItem label="Model" value={agent.modelName} />
            )}
            {agent.temperature !== undefined && (
              <ConfigItem label="Temperature" value={agent.temperature.toString()} />
            )}
            {agent.maxTokens !== undefined && (
              <ConfigItem label="Max Tokens" value={agent.maxTokens.toString()} />
            )}
            <ConfigItem
              label="Tool Approval"
              value={agent.toolApprovalMode}
              capitalize
            />
          </div>
        </CollapsibleSection>

        {/* Tools section */}
        <CollapsibleSection
          title="Enabled Tools"
          icon={Code}
          isExpanded={expandedSections.includes('tools')}
          onToggle={() => toggleSection('tools')}
        >
          {(agent.enabledTools || []).length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {(agent.enabledTools || []).map((tool) => (
                <span
                  key={tool}
                  className="px-2 py-1 rounded-md bg-white/[0.04] text-xs text-white/60 font-mono"
                >
                  {tool}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-white/40">No tools enabled</p>
          )}
        </CollapsibleSection>

        {/* Sandbox section */}
        <CollapsibleSection
          title="Sandbox & Security"
          icon={Shield}
          isExpanded={expandedSections.includes('sandbox')}
          onToggle={() => toggleSection('sandbox')}
        >
          <div className="space-y-3">
            <ConfigItem
              label="Sandbox"
              value={agent.sandboxEnabled ? 'Enabled' : 'Disabled'}
            />
            <ConfigItem
              label="Network Access"
              value={agent.networkAccess ? 'Allowed' : 'Blocked'}
            />
            {(agent.allowedPaths || []).length > 0 && (
              <div>
                <p className="text-xs text-white/40 mb-1">Allowed Paths</p>
                <div className="space-y-1">
                  {(agent.allowedPaths || []).map((path, i) => (
                    <p key={i} className="text-sm text-white/60 font-mono">
                      {path}
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CollapsibleSection>

        {/* System prompt section */}
        {agent.systemPrompt && (
          <CollapsibleSection
            title="System Prompt"
            icon={Code}
            isExpanded={expandedSections.includes('prompt')}
            onToggle={() => toggleSection('prompt')}
          >
            <pre className="text-sm text-white/60 whitespace-pre-wrap font-mono bg-white/[0.02] p-3 rounded-lg">
              {agent.systemPrompt}
            </pre>
          </CollapsibleSection>
        )}
      </div>
    </motion.div>
  );
}

// Helper components

interface CollapsibleSectionProps {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  isExpanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function CollapsibleSection({
  title,
  icon: Icon,
  isExpanded,
  onToggle,
  children,
}: CollapsibleSectionProps) {
  return (
    <div className="border-b border-white/[0.06]">
      <button
        onClick={onToggle}
        className="w-full flex items-center gap-2 p-4 text-left hover:bg-white/[0.02] transition-colors"
      >
        <Icon className="w-4 h-4 text-white/40" />
        <span className="flex-1 text-sm font-medium text-white/70">{title}</span>
        {isExpanded ? (
          <ChevronDown className="w-4 h-4 text-white/40" />
        ) : (
          <ChevronRight className="w-4 h-4 text-white/40" />
        )}
      </button>
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ConfigItemProps {
  label: string;
  value: string;
  capitalize?: boolean;
}

function ConfigItem({ label, value, capitalize }: ConfigItemProps) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-white/40">{label}</span>
      <span
        className={cn(
          'text-sm text-white/70',
          capitalize && 'capitalize'
        )}
      >
        {value}
      </span>
    </div>
  );
}
