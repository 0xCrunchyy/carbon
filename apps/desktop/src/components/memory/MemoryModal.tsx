'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Trash2, Brain, Lightbulb, BookOpen, MessageSquare, Loader2, FolderOpen, Globe } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassModal, GlassButton, GlassInput, GlassPanel } from '@/components/ui';
import { useMemoryStore, type MemoryItem, type MemoryType, type MemoryScope } from '@/stores/memoryStore';
import { useProjectStore } from '@/stores/projectStore';

export interface MemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const memoryTypeIcons: Record<MemoryType, React.ElementType> = {
  fact: BookOpen,
  preference: Lightbulb,
  context: MessageSquare,
  instruction: Brain,
  pattern: BookOpen,
  decision: Brain,
};

const memoryTypeLabels: Record<MemoryType, string> = {
  fact: 'Fact',
  preference: 'Preference',
  context: 'Context',
  instruction: 'Instruction',
  pattern: 'Pattern',
  decision: 'Decision',
};

// Global memory types
const globalMemoryTypes: MemoryType[] = ['fact', 'preference', 'instruction'];
// Project-specific memory types
const projectMemoryTypes: MemoryType[] = ['context', 'pattern', 'decision'];

export function MemoryModal({ isOpen, onClose }: MemoryModalProps) {
  const { memories, isLoading, addMemory, removeMemory, loadMemories } = useMemoryStore();
  const { projects, activeProjectId } = useProjectStore();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const [newMemoryContent, setNewMemoryContent] = useState('');
  const [newMemoryType, setNewMemoryType] = useState<MemoryType>('fact');
  const [scope, setScope] = useState<MemoryScope>('global');
  const [filter, setFilter] = useState<MemoryType | 'all'>('all');
  const [isAdding, setIsAdding] = useState(false);

  // Load memories when modal opens
  useEffect(() => {
    if (isOpen) {
      loadMemories('global');
      if (activeProject?.path) {
        loadMemories('project', activeProject.path);
      }
    }
  }, [isOpen, activeProject?.path, loadMemories]);

  // Update available types based on scope
  const availableTypes = scope === 'global' ? globalMemoryTypes : projectMemoryTypes;

  // Reset memory type when scope changes
  useEffect(() => {
    if (!availableTypes.includes(newMemoryType)) {
      setNewMemoryType(availableTypes[0]);
    }
  }, [scope, availableTypes, newMemoryType]);

  // Filter memories by scope and type
  const filteredMemories = memories.filter((m) => {
    // Scope filter
    if (scope === 'global' && m.scope !== 'global') return false;
    if (scope === 'project' && m.scope !== 'project') return false;
    if (scope === 'project' && m.project_path !== activeProject?.path) return false;

    // Type filter
    if (filter !== 'all' && m.memory_type !== filter) return false;

    return true;
  });

  const handleAddMemory = async () => {
    if (!newMemoryContent.trim()) return;
    if (scope === 'project' && !activeProject?.path) return;

    setIsAdding(true);
    try {
      await addMemory({
        type: newMemoryType,
        content: newMemoryContent.trim(),
        source: 'manual',
        scope,
        projectPath: scope === 'project' ? activeProject?.path : undefined,
      });
      setNewMemoryContent('');
    } catch (error) {
      console.error('Failed to add memory:', error);
    } finally {
      setIsAdding(false);
    }
  };

  const handleRemoveMemory = async (memory: MemoryItem) => {
    try {
      await removeMemory(memory.id, memory.scope, memory.project_path);
    } catch (error) {
      console.error('Failed to remove memory:', error);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAddMemory();
    }
  };

  return (
    <GlassModal isOpen={isOpen} onClose={onClose} size="lg" showCloseButton={false}>
      <div className="flex flex-col h-[70vh]">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Brain className="w-5 h-5 text-blue-500 dark:text-blue-400" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white/90">Memory</h2>
            <span className="text-sm text-gray-400 dark:text-white/40">({memories.length} items)</span>
          </div>
          <GlassButton variant="ghost" size="icon" onClick={onClose} className="h-7 w-7">
            <X className="w-4 h-4" />
          </GlassButton>
        </div>

        {/* Scope selector */}
        <div className="flex gap-2 mb-4">
          <button
            onClick={() => setScope('global')}
            className={cn(
              'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors',
              scope === 'global'
                ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
            )}
          >
            <Globe className="w-4 h-4" />
            Global
          </button>
          <button
            onClick={() => setScope('project')}
            disabled={!activeProject}
            className={cn(
              'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition-colors',
              scope === 'project'
                ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05]',
              !activeProject && 'opacity-50 cursor-not-allowed'
            )}
          >
            <FolderOpen className="w-4 h-4" />
            Project
            {activeProject && (
              <span className="text-xs text-gray-400 dark:text-white/30 truncate max-w-[100px]">
                ({activeProject.name})
              </span>
            )}
          </button>
        </div>

        {/* Add new memory */}
        <div className="mb-4">
          <div className="flex gap-2 mb-2 flex-wrap">
            {availableTypes.map((type) => {
              const Icon = memoryTypeIcons[type];
              return (
                <button
                  key={type}
                  onClick={() => setNewMemoryType(type)}
                  className={cn(
                    'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors',
                    newMemoryType === type
                      ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                      : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
                  )}
                >
                  <Icon className="w-3 h-3" />
                  {memoryTypeLabels[type]}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <GlassInput
              value={newMemoryContent}
              onChange={(e) => setNewMemoryContent(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={scope === 'project' ? `Add ${memoryTypeLabels[newMemoryType].toLowerCase()} for ${activeProject?.name}...` : 'Add a memory...'}
              className="flex-1"
              disabled={scope === 'project' && !activeProject}
            />
            <GlassButton
              variant="primary"
              onClick={handleAddMemory}
              disabled={!newMemoryContent.trim() || isAdding || (scope === 'project' && !activeProject)}
            >
              {isAdding ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              Add
            </GlassButton>
          </div>
        </div>

        {/* Filter */}
        <div className="flex gap-2 mb-4 flex-wrap">
          <button
            onClick={() => setFilter('all')}
            className={cn(
              'px-2 py-1 rounded-lg text-xs transition-colors',
              filter === 'all'
                ? 'bg-gray-200 dark:bg-white/10 text-gray-900 dark:text-white/90'
                : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70'
            )}
          >
            All
          </button>
          {availableTypes.map((type) => (
            <button
              key={type}
              onClick={() => setFilter(type)}
              className={cn(
                'px-2 py-1 rounded-lg text-xs transition-colors',
                filter === type
                  ? 'bg-gray-200 dark:bg-white/10 text-gray-900 dark:text-white/90'
                  : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70'
              )}
            >
              {memoryTypeLabels[type]}
            </button>
          ))}
        </div>

        {/* Memory list */}
        <div className="flex-1 overflow-y-auto space-y-2">
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 text-gray-400 dark:text-white/40 animate-spin" />
            </div>
          ) : (
            <AnimatePresence>
              {filteredMemories.length > 0 ? (
                filteredMemories.map((memory) => {
                  const Icon = memoryTypeIcons[memory.memory_type] || Brain;
                  return (
                    <motion.div
                      key={memory.id}
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="group flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-white/[0.06] hover:bg-gray-100 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <Icon className="w-4 h-4 text-gray-400 dark:text-white/40 mt-0.5 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-700 dark:text-white/80">{memory.content}</p>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className="text-[10px] text-gray-400 dark:text-white/30">
                            {memoryTypeLabels[memory.memory_type] || memory.memory_type}
                          </span>
                          {memory.source && (
                            <span className="text-[10px] text-gray-400 dark:text-white/30">
                              via {memory.source}
                            </span>
                          )}
                          <span className="text-[10px] text-gray-400 dark:text-white/30">
                            {new Date(memory.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveMemory(memory)}
                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 dark:text-white/40 hover:text-red-500 dark:hover:text-red-400 transition-all"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  );
                })
              ) : (
                <div className="text-center py-8">
                  <Brain className="w-8 h-8 text-gray-300 dark:text-white/20 mx-auto mb-2" />
                  <p className="text-sm text-gray-400 dark:text-white/40">
                    {scope === 'project' && !activeProject
                      ? 'Select a project to add project-specific memories'
                      : 'No memories yet'}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-white/30 mt-1">
                    {scope === 'global'
                      ? 'Add global memories that apply to all projects'
                      : 'Add context, patterns, and decisions for this project'}
                  </p>
                </div>
              )}
            </AnimatePresence>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-4 border-t border-gray-200 dark:border-white/[0.06]">
          <p className="text-xs text-gray-400 dark:text-white/30">
            Memories are stored in ~/.carbon and can be searched with{' '}
            <kbd className="px-1 py-0.5 rounded bg-gray-200 dark:bg-white/10 font-mono text-[10px]">
              {typeof navigator !== 'undefined' && navigator.platform?.toLowerCase().includes('mac') ? '⌘' : 'Ctrl'}K
            </kbd>
          </p>
        </div>
      </div>
    </GlassModal>
  );
}
