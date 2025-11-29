'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Clock, Info } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassInput, GlassTextarea, GlassButton } from '@/components/ui';
import { useAgentsStore } from '@/stores/agentsStore';
import { CRON_PRESETS, describeCronExpression, type ScheduleApprovalMode } from '@carbon/shared/types';

interface ScheduleEditorProps {
  agentId: string | null;
  scheduleId?: string;
  onClose: () => void;
}

export function ScheduleEditor({ agentId, scheduleId, onClose }: ScheduleEditorProps) {
  const { createSchedule, updateSchedule, agents, schedules } = useAgentsStore();

  const existingSchedule = scheduleId ? schedules.find((s) => s.id === scheduleId) : null;
  const agent = agents.find((a) => a.id === (existingSchedule?.agentId || agentId));

  const [name, setName] = useState(existingSchedule?.name || '');
  const [prompt, setPrompt] = useState(existingSchedule?.prompt || '');
  const [cronExpression, setCronExpression] = useState(existingSchedule?.cronExpression || '0 9 * * *');
  const [timezone, setTimezone] = useState(existingSchedule?.timezone || 'UTC');
  const [approvalMode, setApprovalMode] = useState<ScheduleApprovalMode>(
    (existingSchedule?.approvalMode as ScheduleApprovalMode) || 'queue'
  );
  const [enabled, setEnabled] = useState(existingSchedule?.enabled ?? true);

  const [showCustomCron, setShowCustomCron] = useState(
    !CRON_PRESETS.some((p) => p.expression === (existingSchedule?.cronExpression || '0 9 * * *'))
  );
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim() || !prompt.trim() || !cronExpression.trim()) return;
    if (!agentId && !existingSchedule?.agentId) return;

    setIsSaving(true);
    try {
      if (existingSchedule) {
        await updateSchedule(existingSchedule.id, {
          name,
          prompt,
          cronExpression,
          timezone,
          approvalMode,
          enabled,
        });
      } else {
        await createSchedule({
          agentId: agentId!,
          name,
          prompt,
          cronExpression,
          timezone,
          approvalMode,
          enabled,
        });
      }
      onClose();
    } catch (error) {
      console.error('Failed to save schedule:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const selectPreset = (expression: string) => {
    setCronExpression(expression);
    setShowCustomCron(false);
  };

  return (
    <div className="space-y-6">
      {/* Agent info */}
      {agent && (
        <div className="flex items-center gap-3 p-3 rounded-lg bg-white/[0.02] border border-white/[0.06]">
          <div
            className="w-10 h-10 rounded-lg flex items-center justify-center text-lg"
            style={{ backgroundColor: `${agent.color}20` }}
          >
            {agent.icon || '🤖'}
          </div>
          <div>
            <p className="text-sm font-medium text-white/80">{agent.name}</p>
            <p className="text-xs text-white/40">Scheduling for this agent</p>
          </div>
        </div>
      )}

      {/* Name */}
      <div>
        <label className="block text-sm font-medium text-white/70 mb-2">
          Schedule Name *
        </label>
        <GlassInput
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g., Daily Code Review"
        />
      </div>

      {/* Prompt */}
      <div>
        <label className="block text-sm font-medium text-white/70 mb-2">
          Task Prompt *
        </label>
        <GlassTextarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="What should the agent do when this schedule runs?"
          className="min-h-[100px]"
        />
      </div>

      {/* Schedule */}
      <div>
        <label className="block text-sm font-medium text-white/70 mb-2">
          Schedule
        </label>

        {/* Presets */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          {CRON_PRESETS.slice(0, 6).map((preset) => (
            <button
              key={preset.expression}
              onClick={() => selectPreset(preset.expression)}
              className={cn(
                'px-3 py-2 rounded-lg text-sm text-left',
                'border transition-colors',
                cronExpression === preset.expression && !showCustomCron
                  ? 'bg-blue-500/20 border-blue-500/30 text-blue-300'
                  : 'bg-white/[0.02] border-white/[0.06] text-white/50 hover:text-white/70 hover:bg-white/[0.04]'
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Custom cron toggle */}
        <button
          onClick={() => setShowCustomCron(!showCustomCron)}
          className="text-sm text-blue-400 hover:text-blue-300 mb-2"
        >
          {showCustomCron ? 'Use preset' : 'Custom cron expression'}
        </button>

        {/* Custom cron input */}
        {showCustomCron && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="space-y-2"
          >
            <GlassInput
              value={cronExpression}
              onChange={(e) => setCronExpression(e.target.value)}
              placeholder="* * * * *"
              className="font-mono"
            />
            <div className="flex items-center gap-2 text-xs text-white/40">
              <Info className="w-3.5 h-3.5" />
              <span>Format: minute hour day-of-month month day-of-week</span>
            </div>
          </motion.div>
        )}

        {/* Schedule description */}
        <div className="mt-3 flex items-center gap-2 p-3 rounded-lg bg-white/[0.02]">
          <Clock className="w-4 h-4 text-white/40" />
          <span className="text-sm text-white/60">
            {describeCronExpression(cronExpression)}
          </span>
        </div>
      </div>

      {/* Approval mode */}
      <div>
        <label className="block text-sm font-medium text-white/70 mb-2">
          Tool Approval for Scheduled Runs
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setApprovalMode('queue')}
            className={cn(
              'p-3 rounded-lg text-left',
              'border transition-colors',
              approvalMode === 'queue'
                ? 'bg-blue-500/20 border-blue-500/30'
                : 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]'
            )}
          >
            <p className={cn('text-sm font-medium', approvalMode === 'queue' ? 'text-blue-300' : 'text-white/70')}>
              Queue for Review
            </p>
            <p className="text-xs text-white/40 mt-0.5">
              Pause and wait for approval when needed
            </p>
          </button>
          <button
            onClick={() => setApprovalMode('auto')}
            className={cn(
              'p-3 rounded-lg text-left',
              'border transition-colors',
              approvalMode === 'auto'
                ? 'bg-orange-500/20 border-orange-500/30'
                : 'bg-white/[0.02] border-white/[0.06] hover:bg-white/[0.04]'
            )}
          >
            <p className={cn('text-sm font-medium', approvalMode === 'auto' ? 'text-orange-300' : 'text-white/70')}>
              Auto-approve
            </p>
            <p className="text-xs text-white/40 mt-0.5">
              Automatically approve all tool calls
            </p>
          </button>
        </div>
      </div>

      {/* Enabled toggle */}
      <div className="flex items-center justify-between p-4 rounded-lg bg-white/[0.02] border border-white/[0.06]">
        <div>
          <p className="text-sm font-medium text-white/70">Enable Schedule</p>
          <p className="text-xs text-white/40 mt-0.5">
            Start running immediately after creation
          </p>
        </div>
        <button
          onClick={() => setEnabled(!enabled)}
          className={cn(
            'w-12 h-6 rounded-full transition-colors',
            enabled ? 'bg-blue-500' : 'bg-white/[0.1]'
          )}
        >
          <div
            className={cn(
              'w-5 h-5 rounded-full bg-white transition-transform',
              enabled ? 'translate-x-6' : 'translate-x-0.5'
            )}
          />
        </button>
      </div>

      {/* Footer */}
      <div className="flex justify-end gap-3 pt-4 border-t border-white/[0.06]">
        <GlassButton variant="ghost" onClick={onClose}>
          Cancel
        </GlassButton>
        <GlassButton
          variant="primary"
          onClick={handleSave}
          disabled={!name.trim() || !prompt.trim() || !cronExpression.trim() || isSaving}
        >
          {isSaving ? 'Saving...' : existingSchedule ? 'Update Schedule' : 'Create Schedule'}
        </GlassButton>
      </div>
    </div>
  );
}
