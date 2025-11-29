'use client';

import { useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Bot, History, Calendar, Plus, X, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassModal, GlassTextarea } from '@/components/ui';
import { AgentList } from './AgentList';
import { AgentDetail } from './AgentDetail';
import { AgentRunsList } from './AgentRunsList';
import { AgentEditor } from './AgentEditor';
import { ScheduleEditor } from './ScheduleEditor';
import { useAgentsStore, type AgentsTab } from '@/stores/agentsStore';

const tabs: Array<{ id: AgentsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'agents', label: 'Agents', icon: Bot },
  { id: 'runs', label: 'Runs', icon: History },
  { id: 'schedules', label: 'Schedules', icon: Calendar },
];

export function AgentsView() {
  const {
    activeTab,
    setActiveTab,
    isCreating,
    isEditing,
    selectedAgentId,
    setCreating,
    setEditing,
    selectAgent,
    initializeBackend,
    startRun,
    loadRuns,
    selectRun,
    agents,
  } = useAgentsStore();

  const [showScheduleEditor, setShowScheduleEditor] = useState(false);
  const [scheduleAgentId, setScheduleAgentId] = useState<string | null>(null);
  const [showRunModal, setShowRunModal] = useState(false);
  const [runAgentId, setRunAgentId] = useState<string | null>(null);
  const [runPrompt, setRunPrompt] = useState('');
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);

  // Initialize backend on mount
  useEffect(() => {
    initializeBackend();
  }, [initializeBackend]);

  // Handle creating a new agent
  const handleCreateAgent = useCallback(() => {
    setCreating(true);
  }, [setCreating]);

  // Handle editing an agent
  const handleEditAgent = useCallback(
    (agentId: string) => {
      selectAgent(agentId);
      setEditing(true);
    },
    [selectAgent, setEditing]
  );

  // Handle opening run modal for an agent
  const handleOpenRunModal = useCallback((agentId: string) => {
    setRunAgentId(agentId);
    setRunPrompt('');
    setRunError(null);
    setShowRunModal(true);
  }, []);

  // Handle running an agent with prompt
  const handleRunAgent = useCallback(
    async (agentId: string, prompt: string) => {
      if (!prompt.trim()) return;

      setIsRunning(true);
      setRunError(null);
      try {
        await startRun(agentId, prompt);
        setShowRunModal(false);
        setRunAgentId(null);
        setRunPrompt('');
        setActiveTab('runs');
        await loadRuns(agentId);
      } catch (error) {
        console.error('Failed to start agent run:', error);
        const errorMsg = error instanceof Error ? error.message : String(error);
        setRunError(errorMsg);
      } finally {
        setIsRunning(false);
      }
    },
    [startRun, setActiveTab, loadRuns]
  );

  // Handle closing run modal
  const handleCloseRunModal = useCallback(() => {
    setShowRunModal(false);
    setRunAgentId(null);
    setRunPrompt('');
  }, []);

  // Handle scheduling an agent
  const handleScheduleAgent = useCallback((agentId: string) => {
    setScheduleAgentId(agentId);
    setShowScheduleEditor(true);
  }, []);

  // Handle viewing runs for an agent
  const handleViewRuns = useCallback(() => {
    setActiveTab('runs');
  }, [setActiveTab]);

  // Handle selecting a run
  const handleSelectRun = useCallback(
    (runId: string) => {
      selectRun(runId);
    },
    [selectRun]
  );

  // Handle editor close
  const handleEditorClose = useCallback(() => {
    setCreating(false);
    setEditing(false);
  }, [setCreating, setEditing]);

  // Handle schedule editor close
  const handleScheduleEditorClose = useCallback(() => {
    setShowScheduleEditor(false);
    setScheduleAgentId(null);
  }, []);

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Left panel - Tab content */}
      <div
        className={cn(
          'w-[340px] flex-shrink-0 flex flex-col',
          'bg-white/[0.01] border-r border-white/[0.06]'
        )}
      >
        {/* Tab bar */}
        <div className="flex-shrink-0 p-2 border-b border-white/[0.06]">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.02]">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md',
                    'text-sm transition-colors',
                    isActive
                      ? 'bg-white/[0.08] text-white'
                      : 'text-white/50 hover:text-white/70 hover:bg-white/[0.04]'
                  )}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          <AnimatePresence mode="wait">
            {activeTab === 'agents' && (
              <motion.div
                key="agents"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full"
              >
                <AgentList
                  onCreateAgent={handleCreateAgent}
                  onRunAgent={handleOpenRunModal}
                  onEditAgent={handleEditAgent}
                  onScheduleAgent={handleScheduleAgent}
                />
              </motion.div>
            )}

            {activeTab === 'runs' && (
              <motion.div
                key="runs"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full overflow-y-auto"
              >
                <div className="p-4 border-b border-white/[0.06]">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-green-500/20 to-blue-500/20">
                      <History className="w-5 h-5 text-green-400" />
                    </div>
                    <div>
                      <h2 className="text-lg font-semibold text-white/90">Run History</h2>
                      <p className="text-xs text-white/50">
                        View past agent executions
                      </p>
                    </div>
                  </div>
                </div>
                <AgentRunsList
                  agentId={selectedAgentId || undefined}
                  onSelectRun={handleSelectRun}
                />
              </motion.div>
            )}

            {activeTab === 'schedules' && (
              <motion.div
                key="schedules"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="h-full"
              >
                <div className="p-4 border-b border-white/[0.06]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-gradient-to-br from-orange-500/20 to-yellow-500/20">
                        <Calendar className="w-5 h-5 text-orange-400" />
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold text-white/90">Schedules</h2>
                        <p className="text-xs text-white/50">
                          Automated agent runs
                        </p>
                      </div>
                    </div>
                    <GlassButton
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (selectedAgentId) {
                          handleScheduleAgent(selectedAgentId);
                        }
                      }}
                      disabled={!selectedAgentId}
                    >
                      <Plus className="w-4 h-4" />
                      Add
                    </GlassButton>
                  </div>
                </div>
                <SchedulesList agentId={selectedAgentId || undefined} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right panel - Detail view */}
      <AgentDetail
        onRun={(prompt) => selectedAgentId && handleRunAgent(selectedAgentId, prompt)}
        onEdit={() => selectedAgentId && handleEditAgent(selectedAgentId)}
        onSchedule={() => selectedAgentId && handleScheduleAgent(selectedAgentId)}
        onViewRuns={handleViewRuns}
      />

      {/* Agent Editor Modal */}
      <GlassModal
        isOpen={isCreating || isEditing}
        onClose={handleEditorClose}
        title={isCreating ? 'Create Agent' : 'Edit Agent'}
        size="lg"
      >
        <AgentEditor
          agentId={isEditing ? selectedAgentId : undefined}
          onClose={handleEditorClose}
        />
      </GlassModal>

      {/* Schedule Editor Modal */}
      <GlassModal
        isOpen={showScheduleEditor}
        onClose={handleScheduleEditorClose}
        title="Create Schedule"
        size="md"
      >
        <ScheduleEditor
          agentId={scheduleAgentId}
          onClose={handleScheduleEditorClose}
        />
      </GlassModal>

      {/* Run Agent Modal */}
      <GlassModal
        isOpen={showRunModal}
        onClose={handleCloseRunModal}
        title="Run Agent"
        size="md"
      >
        {runAgentId && (
          <RunAgentForm
            agent={agents.find((a) => a.id === runAgentId)}
            prompt={runPrompt}
            onPromptChange={setRunPrompt}
            onRun={() => handleRunAgent(runAgentId, runPrompt)}
            onCancel={handleCloseRunModal}
            isRunning={isRunning}
            error={runError}
          />
        )}
      </GlassModal>
    </div>
  );
}

// Run Agent Form component
function RunAgentForm({
  agent,
  prompt,
  onPromptChange,
  onRun,
  onCancel,
  isRunning,
  error,
}: {
  agent?: { name: string; icon?: string; color?: string; description?: string; modelProvider?: string };
  prompt: string;
  onPromptChange: (value: string) => void;
  onRun: () => void;
  onCancel: () => void;
  isRunning: boolean;
  error: string | null;
}) {
  if (!agent) return null;

  return (
    <div className="space-y-4">
      {/* Agent info */}
      <div className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.02] border border-white/[0.06]">
        <div
          className="w-10 h-10 rounded-lg flex items-center justify-center text-lg"
          style={{ backgroundColor: `${agent.color}20` }}
        >
          {agent.icon || '🤖'}
        </div>
        <div>
          <p className="text-sm font-medium text-white/80">{agent.name}</p>
          {agent.description && (
            <p className="text-xs text-white/40 line-clamp-1">{agent.description}</p>
          )}
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      )}

      {/* Prompt input */}
      <div>
        <label className="block text-sm font-medium text-white/70 mb-2">
          What should this agent do?
        </label>
        <GlassTextarea
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          placeholder="Enter a task for this agent..."
          className="min-h-[120px]"
          autoFocus
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-2">
        <GlassButton variant="ghost" onClick={onCancel} disabled={isRunning}>
          Cancel
        </GlassButton>
        <GlassButton
          variant="primary"
          onClick={onRun}
          disabled={!prompt.trim() || isRunning}
        >
          {isRunning ? (
            <>
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Starting...
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              Run Agent
            </>
          )}
        </GlassButton>
      </div>
    </div>
  );
}

// Simple schedules list component
function SchedulesList({ agentId }: { agentId?: string }) {
  const { schedules, toggleSchedule, deleteSchedule, isLoadingSchedules } = useAgentsStore();

  const filteredSchedules = agentId
    ? schedules.filter((s) => s.agentId === agentId)
    : schedules;

  if (isLoadingSchedules) {
    return (
      <div className="flex items-center justify-center h-32">
        <div className="w-6 h-6 border-2 border-white/20 border-t-white/60 rounded-full animate-spin" />
      </div>
    );
  }

  if (filteredSchedules.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-32 text-center px-4">
        <Calendar className="w-10 h-10 text-white/20 mb-3" />
        <p className="text-sm text-white/50">No schedules</p>
        <p className="text-xs text-white/30 mt-1">
          Create a schedule to run agents automatically
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-2">
      {filteredSchedules.map((schedule) => (
        <div
          key={schedule.id}
          className={cn(
            'p-4 rounded-lg border',
            schedule.enabled
              ? 'bg-white/[0.03] border-white/[0.08]'
              : 'bg-white/[0.01] border-white/[0.04] opacity-60'
          )}
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-white/80">
                {schedule.name}
              </span>
              {schedule.enabled ? (
                <span className="px-1.5 py-0.5 rounded-full bg-green-500/20 text-green-400 text-[10px]">
                  Active
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded-full bg-gray-500/20 text-gray-400 text-[10px]">
                  Paused
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => toggleSchedule(schedule.id, !schedule.enabled)}
                className="p-1.5 rounded-md hover:bg-white/[0.05] text-white/40 hover:text-white/70"
              >
                {schedule.enabled ? '⏸' : '▶️'}
              </button>
              <button
                onClick={() => deleteSchedule(schedule.id)}
                className="p-1.5 rounded-md hover:bg-white/[0.05] text-white/40 hover:text-red-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="text-xs text-white/40 font-mono mb-1">
            {schedule.cronExpression}
          </p>

          {schedule.nextRunAt && schedule.enabled && (
            <p className="text-xs text-white/30">
              Next: {new Date(schedule.nextRunAt).toLocaleString()}
            </p>
          )}

          <div className="flex items-center gap-4 mt-2 text-xs text-white/30">
            <span>{schedule.runCount} runs</span>
            {schedule.failureCount > 0 && (
              <span className="text-red-400">{schedule.failureCount} failures</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
