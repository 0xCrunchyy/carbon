'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Bot,
  Settings,
  Code,
  Shield,
  Sparkles,
  ChevronDown,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassInput, GlassTextarea, GlassButton, GlassDropdown } from '@/components/ui';
import { useAgentsStore, selectSelectedAgent } from '@/stores/agentsStore';
import type {
  AgentDefinitionCreate,
  AgentProvider,
  ToolName,
} from '@carbon/shared/types';
import { AGENT_PROVIDER_LABELS } from '@carbon/shared/types';

const ALL_TOOLS: ToolName[] = [
  'read_file',
  'write_file',
  'edit_file',
  'glob',
  'grep',
  'bash',
  'git',
  'web_fetch',
  'ask_user',
  'spawn_agent',
  'memory_store',
  'memory_recall',
  'todo_write',
];

const PRESET_COLORS = [
  '#3B82F6', // blue
  '#10B981', // green
  '#8B5CF6', // purple
  '#F59E0B', // amber
  '#EF4444', // red
  '#EC4899', // pink
  '#06B6D4', // cyan
  '#84CC16', // lime
];

const PRESET_ICONS = ['🤖', '🔍', '🧪', '📝', '🛡️', '📦', '⚡', '🎯', '🔧', '💡'];

interface AgentEditorProps {
  agentId?: string | null;
  onClose: () => void;
}

export function AgentEditor({ agentId, onClose }: AgentEditorProps) {
  const agent = useAgentsStore(selectSelectedAgent);
  const { createAgent, updateAgent, agents } = useAgentsStore();

  const isEditing = !!agentId && !!agent;
  const editingAgent = isEditing ? agent : null;

  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('🤖');
  const [color, setColor] = useState('#3B82F6');
  const [provider, setProvider] = useState<AgentProvider>('carbon');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [modelName, setModelName] = useState('');
  const [temperature, setTemperature] = useState(0.7);
  const [enabledTools, setEnabledTools] = useState<ToolName[]>([]);
  const [toolApprovalMode, setToolApprovalMode] = useState<'auto' | 'ask' | 'deny'>('ask');
  const [sandboxEnabled, setSandboxEnabled] = useState(true);
  const [networkAccess, setNetworkAccess] = useState(true);

  const [activeSection, setActiveSection] = useState<'basic' | 'behavior' | 'tools' | 'security'>('basic');
  const [isSaving, setIsSaving] = useState(false);

  // Load existing agent data when editing
  useEffect(() => {
    if (editingAgent) {
      setName(editingAgent.name);
      setDescription(editingAgent.description || '');
      setIcon(editingAgent.icon || '🤖');
      setColor(editingAgent.color || '#3B82F6');
      setProvider(editingAgent.provider);
      setSystemPrompt(editingAgent.systemPrompt || '');
      setModelName(editingAgent.modelName || '');
      setTemperature(editingAgent.temperature || 0.7);
      setEnabledTools((editingAgent.enabledTools || []) as ToolName[]);
      setToolApprovalMode((editingAgent.toolApprovalMode || 'ask') as 'auto' | 'ask' | 'deny');
      setSandboxEnabled(editingAgent.sandboxEnabled ?? true);
      setNetworkAccess(editingAgent.networkAccess ?? true);
    }
  }, [editingAgent]);

  const handleSave = async () => {
    if (!name.trim()) return;

    setIsSaving(true);
    try {
      if (isEditing && agentId) {
        await updateAgent(agentId, {
          name,
          description: description || undefined,
          icon,
          color,
          provider,
          systemPrompt: systemPrompt || undefined,
          modelName: modelName || undefined,
          temperature,
          enabledTools,
          toolApprovalMode,
          sandboxEnabled,
          networkAccess,
        });
      } else {
        const definition: AgentDefinitionCreate = {
          name,
          description: description || undefined,
          icon,
          color,
          provider,
          providerConfig: { type: provider },
          systemPrompt: systemPrompt || undefined,
          modelName: modelName || undefined,
          temperature,
          enabledTools,
          toolApprovalMode,
          sandboxEnabled,
          networkAccess,
        };
        await createAgent(definition);
      }
      onClose();
    } catch (error) {
      console.error('Failed to save agent:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const toggleTool = (tool: ToolName) => {
    setEnabledTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  };

  const sections = [
    { id: 'basic', label: 'Basic Info', icon: Bot },
    { id: 'behavior', label: 'Behavior', icon: Sparkles },
    { id: 'tools', label: 'Tools', icon: Code },
    { id: 'security', label: 'Security', icon: Shield },
  ] as const;

  return (
    <div className="flex flex-col max-h-[80vh]">
      {/* Section tabs */}
      <div className="flex-shrink-0 flex gap-1 p-1 mb-4 rounded-lg bg-white/[0.02] border border-white/[0.06]">
        {sections.map((section) => {
          const Icon = section.icon;
          const isActive = activeSection === section.id;
          return (
            <button
              key={section.id}
              onClick={() => setActiveSection(section.id)}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-md',
                'text-sm transition-colors',
                isActive
                  ? 'bg-white/[0.08] text-white'
                  : 'text-white/50 hover:text-white/70 hover:bg-white/[0.04]'
              )}
            >
              <Icon className="w-4 h-4" />
              {section.label}
            </button>
          );
        })}
      </div>

      {/* Form content */}
      <div className="flex-1 overflow-y-auto space-y-6 pr-2">
        {/* Basic Info */}
        {activeSection === 'basic' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Name */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Name *
              </label>
              <GlassInput
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="My Agent"
              />
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Description
              </label>
              <GlassTextarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does this agent do?"
                className="min-h-[80px]"
              />
            </div>

            {/* Icon and Color */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-white/70 mb-2">
                  Icon
                </label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_ICONS.map((emoji) => (
                    <button
                      key={emoji}
                      onClick={() => setIcon(emoji)}
                      className={cn(
                        'w-10 h-10 rounded-lg text-xl',
                        'border transition-colors',
                        icon === emoji
                          ? 'bg-white/[0.1] border-white/[0.2]'
                          : 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.05]'
                      )}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-white/70 mb-2">
                  Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setColor(c)}
                      className={cn(
                        'w-8 h-8 rounded-lg',
                        'border-2 transition-all',
                        color === c
                          ? 'border-white scale-110'
                          : 'border-transparent hover:scale-105'
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Provider */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Provider
              </label>
              <div className="flex gap-2">
                {(['carbon', 'claude_sdk', 'codex'] as AgentProvider[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setProvider(p)}
                    className={cn(
                      'flex-1 px-3 py-2 rounded-lg text-sm',
                      'border transition-colors',
                      provider === p
                        ? 'bg-white/[0.08] border-white/[0.15] text-white'
                        : 'bg-white/[0.02] border-white/[0.06] text-white/50 hover:text-white/70'
                    )}
                  >
                    {AGENT_PROVIDER_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* Behavior */}
        {activeSection === 'behavior' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* System Prompt */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                System Prompt
              </label>
              <GlassTextarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                placeholder="Instructions for the agent..."
                className="min-h-[200px] font-mono text-sm"
              />
            </div>

            {/* Model */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Model
              </label>
              <GlassInput
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                placeholder="e.g., claude-3-5-sonnet-20241022"
              />
            </div>

            {/* Temperature */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Temperature: {temperature}
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full h-2 bg-white/[0.1] rounded-lg appearance-none cursor-pointer"
              />
              <div className="flex justify-between text-xs text-white/30 mt-1">
                <span>Precise</span>
                <span>Creative</span>
              </div>
            </div>
          </motion.div>
        )}

        {/* Tools */}
        {activeSection === 'tools' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Tool Approval Mode */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Tool Approval
              </label>
              <div className="flex gap-2">
                {(['auto', 'ask', 'deny'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => setToolApprovalMode(mode)}
                    className={cn(
                      'flex-1 px-3 py-2 rounded-lg text-sm capitalize',
                      'border transition-colors',
                      toolApprovalMode === mode
                        ? 'bg-white/[0.08] border-white/[0.15] text-white'
                        : 'bg-white/[0.02] border-white/[0.06] text-white/50 hover:text-white/70'
                    )}
                  >
                    {mode === 'auto' ? 'Auto-approve' : mode === 'ask' ? 'Ask first' : 'Deny all'}
                  </button>
                ))}
              </div>
            </div>

            {/* Enabled Tools */}
            <div>
              <label className="block text-sm font-medium text-white/70 mb-2">
                Enabled Tools ({enabledTools.length})
              </label>
              <div className="grid grid-cols-2 gap-2">
                {ALL_TOOLS.map((tool) => (
                  <button
                    key={tool}
                    onClick={() => toggleTool(tool)}
                    className={cn(
                      'px-3 py-2 rounded-lg text-sm text-left font-mono',
                      'border transition-colors',
                      enabledTools.includes(tool)
                        ? 'bg-blue-500/20 border-blue-500/30 text-blue-300'
                        : 'bg-white/[0.02] border-white/[0.06] text-white/40 hover:text-white/60'
                    )}
                  >
                    {tool}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* Security */}
        {activeSection === 'security' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Sandbox */}
            <div className="flex items-center justify-between p-4 rounded-lg bg-white/[0.02] border border-white/[0.06]">
              <div>
                <p className="text-sm font-medium text-white/70">Sandbox Mode</p>
                <p className="text-xs text-white/40 mt-0.5">
                  Restrict file system and command access
                </p>
              </div>
              <button
                onClick={() => setSandboxEnabled(!sandboxEnabled)}
                className={cn(
                  'w-12 h-6 rounded-full transition-colors',
                  sandboxEnabled ? 'bg-blue-500' : 'bg-white/[0.1]'
                )}
              >
                <div
                  className={cn(
                    'w-5 h-5 rounded-full bg-white transition-transform',
                    sandboxEnabled ? 'translate-x-6' : 'translate-x-0.5'
                  )}
                />
              </button>
            </div>

            {/* Network Access */}
            <div className="flex items-center justify-between p-4 rounded-lg bg-white/[0.02] border border-white/[0.06]">
              <div>
                <p className="text-sm font-medium text-white/70">Network Access</p>
                <p className="text-xs text-white/40 mt-0.5">
                  Allow agent to make web requests
                </p>
              </div>
              <button
                onClick={() => setNetworkAccess(!networkAccess)}
                className={cn(
                  'w-12 h-6 rounded-full transition-colors',
                  networkAccess ? 'bg-blue-500' : 'bg-white/[0.1]'
                )}
              >
                <div
                  className={cn(
                    'w-5 h-5 rounded-full bg-white transition-transform',
                    networkAccess ? 'translate-x-6' : 'translate-x-0.5'
                  )}
                />
              </button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Footer */}
      <div className="flex-shrink-0 flex justify-end gap-3 pt-4 mt-4 border-t border-white/[0.06]">
        <GlassButton variant="ghost" onClick={onClose}>
          Cancel
        </GlassButton>
        <GlassButton
          variant="primary"
          onClick={handleSave}
          disabled={!name.trim() || isSaving}
        >
          {isSaving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Agent'}
        </GlassButton>
      </div>
    </div>
  );
}
