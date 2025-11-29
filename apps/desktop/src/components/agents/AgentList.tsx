'use client';

import { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Search, Bot } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassInput, GlassButton } from '@/components/ui';
import { AgentCard } from './AgentCard';
import {
  useAgentsStore,
  selectFilteredAgents,
  type AgentsFilter,
} from '@/stores/agentsStore';

const filterOptions: Array<{ id: AgentsFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'mine', label: 'My Agents' },
  { id: 'templates', label: 'Templates' },
];

interface AgentListProps {
  onCreateAgent: () => void;
  onRunAgent: (agentId: string) => void;
  onEditAgent: (agentId: string) => void;
  onScheduleAgent: (agentId: string) => void;
}

export function AgentList({
  onCreateAgent,
  onRunAgent,
  onEditAgent,
  onScheduleAgent,
}: AgentListProps) {
  const {
    selectedAgentId,
    filter,
    searchQuery,
    isLoadingAgents,
    selectAgent,
    duplicateAgent,
    deleteAgent,
    setFilter,
    setSearchQuery,
    agents: allAgents,
  } = useAgentsStore();

  const agents = useAgentsStore(selectFilteredAgents);

  // Group agents by type
  const { templates, userAgents } = useMemo(() => {
    const templates = agents.filter((a) => a.isTemplate);
    const userAgents = agents.filter((a) => !a.isTemplate);
    return { templates, userAgents };
  }, [agents]);

  const handleDuplicate = async (id: string) => {
    try {
      const newId = await duplicateAgent(id);
      selectAgent(newId);
    } catch (error) {
      console.error('Failed to duplicate agent:', error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAgent(id);
    } catch (error) {
      console.error('Failed to delete agent:', error);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 p-3 space-y-3 border-b border-white/[0.06]">
        {/* Title row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-gradient-to-br from-purple-500/20 to-blue-500/20">
              <Bot className="w-4 h-4 text-purple-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white/90">Agents</h2>
              <p className="text-[11px] text-white/40">{allAgents.length} available</p>
            </div>
          </div>
          <GlassButton variant="primary" size="sm" onClick={onCreateAgent} className="h-8 px-2.5 text-xs">
            <Plus className="w-3.5 h-3.5" />
            New
          </GlassButton>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
          <GlassInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search agents..."
            className="pl-9 h-9"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.02] border border-white/[0.06]">
          {filterOptions.map((option) => (
            <button
              key={option.id}
              onClick={() => setFilter(option.id)}
              className={cn(
                'flex-1 px-3 py-1.5 rounded-md text-xs font-medium transition-colors',
                filter === option.id
                  ? 'bg-white/[0.08] text-white'
                  : 'text-white/50 hover:text-white/70 hover:bg-white/[0.04]'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Agent list */}
      <div className="flex-1 overflow-y-auto p-4">
        {isLoadingAgents ? (
          <div className="flex items-center justify-center h-32">
            <div className="w-6 h-6 border-2 border-white/20 border-t-white/60 rounded-full animate-spin" />
          </div>
        ) : agents.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-center">
            <Bot className="w-10 h-10 text-white/20 mb-3" />
            <p className="text-sm text-white/50">No agents found</p>
            <p className="text-xs text-white/30 mt-1">
              {searchQuery
                ? 'Try a different search term'
                : 'Create your first agent to get started'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* User agents */}
            {filter !== 'templates' && userAgents.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-white/40 uppercase tracking-wider mb-3">
                  My Agents ({userAgents.length})
                </h3>
                <div className="grid grid-cols-1 gap-3">
                  <AnimatePresence mode="popLayout">
                    {userAgents.map((agent) => (
                      <AgentCard
                        key={agent.id}
                        agent={agent}
                        isSelected={selectedAgentId === agent.id}
                        onSelect={() => selectAgent(agent.id)}
                        onRun={() => onRunAgent(agent.id)}
                        onEdit={() => onEditAgent(agent.id)}
                        onDuplicate={() => handleDuplicate(agent.id)}
                        onDelete={() => handleDelete(agent.id)}
                        onSchedule={() => onScheduleAgent(agent.id)}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}

            {/* Templates */}
            {filter !== 'mine' && templates.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-white/40 uppercase tracking-wider mb-3">
                  Templates ({templates.length})
                </h3>
                <div className="grid grid-cols-1 gap-3">
                  <AnimatePresence mode="popLayout">
                    {templates.map((agent) => (
                      <AgentCard
                        key={agent.id}
                        agent={agent}
                        isSelected={selectedAgentId === agent.id}
                        onSelect={() => selectAgent(agent.id)}
                        onRun={() => onRunAgent(agent.id)}
                        onEdit={() => onEditAgent(agent.id)}
                        onDuplicate={() => handleDuplicate(agent.id)}
                        onDelete={() => handleDelete(agent.id)}
                        onSchedule={() => onScheduleAgent(agent.id)}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
