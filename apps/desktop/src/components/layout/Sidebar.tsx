'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Image from 'next/image';
import {
  FolderOpen,
  MessageSquare,
  Brain,
  Settings,
  ChevronDown,
  ChevronRight,
  Plus,
  Search,
  History,
  Sparkles,
  X,
} from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';
import { cn } from '@/lib/utils';
import { GlassPanel, GlassButton, GlassInput, GlassTooltip } from '@/components/ui';

interface Project {
  id: string;
  name: string;
  path: string;
  isActive?: boolean;
}

interface ConversationGroup {
  label: string;
  conversations: {
    id: string;
    title: string;
    preview?: string;
    createdAt: string;
  }[];
}

export interface SidebarProps {
  projects?: Project[];
  conversationGroups?: ConversationGroup[];
  memoryCount?: number;
  onNewChat?: () => void;
  onSelectConversation?: (id: string) => void;
  onDeleteConversation?: (id: string) => void;
  onSelectProject?: (id: string) => void;
  onDeleteProject?: (id: string) => void;
  onAddProject?: (name: string, path: string) => void;
  onOpenSettings?: () => void;
  onEditMemory?: () => void;
  onOpenSearch?: () => void;
}

export function Sidebar({
  projects = [],
  conversationGroups = [],
  memoryCount = 0,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onSelectProject,
  onDeleteProject,
  onAddProject,
  onOpenSettings,
  onEditMemory,
  onOpenSearch,
}: SidebarProps) {
  const [projectsExpanded, setProjectsExpanded] = useState(true);
  const [historyExpanded, setHistoryExpanded] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const handleAddProject = useCallback(async () => {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: 'Select project folder',
      });

      if (selected && typeof selected === 'string') {
        const name = selected.split('/').pop() || 'New Project';
        onAddProject?.(name, selected);
      }
    } catch (error) {
      console.error('Failed to select project folder:', error);
    }
  }, [onAddProject]);

  return (
    <aside
      className={cn(
        'w-64 flex flex-col',
        'bg-white/95 dark:bg-carbon-bg-secondary/50 backdrop-blur-xl',
        'border-r border-gray-200 dark:border-white/[0.06]'
      )}
    >
      {/* Logo and App Name - positioned below macOS traffic lights */}
      <div className="h-12 flex-shrink-0 flex items-center px-4 gap-2.5">
        <Image
          src="/app-logo.png"
          alt="Carbon"
          width={26}
          height={26}
          className="rounded-lg"
        />
        <span className="text-xl font-semibold text-gray-900 dark:text-white">Carbon</span>
      </div>

      {/* New Chat Button */}
      <div className="px-3 py-2">
        <GlassButton
          variant="primary"
          className="w-full justify-center gap-2"
          onClick={onNewChat}
          glow
        >
          <Plus className="w-4 h-4" />
          New Chat
        </GlassButton>
      </div>

      {/* Search */}
      <div className="px-3 pb-3 pt-2">
        <button
          onClick={onOpenSearch}
          className={cn(
            'w-full flex items-center gap-2 px-3 h-9 rounded-xl text-sm',
            'bg-black/[0.03] dark:bg-white/[0.03] backdrop-blur-sm',
            'border border-black/[0.08] dark:border-white/[0.08]',
            'text-gray-400 dark:text-white/40',
            'hover:bg-black/[0.05] dark:hover:bg-white/[0.05]',
            'hover:border-black/[0.12] dark:hover:border-white/[0.12]',
            'transition-all duration-150'
          )}
        >
          <Search className="w-4 h-4" />
          <span className="flex-1 text-left">Search memory...</span>
          <kbd className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-white/10 font-mono text-[10px] text-gray-500 dark:text-white/50">
            {typeof navigator !== 'undefined' && navigator.platform?.toLowerCase().includes('mac') ? '⌘' : 'Ctrl'}K
          </kbd>
        </button>
      </div>

      {/* Local filter for conversations */}
      <div className="px-3 pb-2">
        <GlassInput
          placeholder="Filter conversations..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          icon={<Search className="w-3.5 h-3.5" />}
          className="h-8 text-xs"
        />
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-3 space-y-4">
        {/* Projects Section */}
        <section>
          <div className="flex items-center justify-between mb-2">
            <button
              onClick={() => setProjectsExpanded(!projectsExpanded)}
              className="flex items-center gap-2 text-left text-xs font-medium text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 transition-colors"
            >
              {projectsExpanded ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronRight className="w-3 h-3" />
              )}
              <FolderOpen className="w-3.5 h-3.5" />
              Projects
            </button>
            <GlassTooltip content="Add project" side="right">
              <button
                onClick={handleAddProject}
                className="p-1 rounded-md text-gray-400 dark:text-white/40 hover:text-gray-600 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </GlassTooltip>
          </div>

          <AnimatePresence>
            {projectsExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="space-y-1 overflow-hidden"
              >
                {projects.length > 0 ? (
                  projects.map((project) => (
                    <div key={project.id} className="group relative">
                      <button
                        onClick={() => onSelectProject?.(project.id)}
                        className={cn(
                          'w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-sm',
                          'transition-colors duration-150',
                          project.isActive
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                            : 'text-gray-700 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05] hover:text-gray-900 dark:hover:text-white/90'
                        )}
                      >
                        <span className="truncate pr-5">{project.name}</span>
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteProject?.(project.id);
                        }}
                        className={cn(
                          'absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-md',
                          'opacity-0 group-hover:opacity-100',
                          'text-gray-400 dark:text-white/40 hover:text-red-500 dark:hover:text-red-400',
                          'hover:bg-gray-200 dark:hover:bg-white/10',
                          'transition-all duration-150'
                        )}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 dark:text-white/40 px-2 py-1">
                    No projects yet
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* History Section */}
        <section>
          <button
            onClick={() => setHistoryExpanded(!historyExpanded)}
            className="flex items-center gap-2 w-full text-left text-xs font-medium text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 transition-colors mb-2"
          >
            {historyExpanded ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronRight className="w-3 h-3" />
            )}
            <History className="w-3.5 h-3.5" />
            History
          </button>

          <AnimatePresence>
            {historyExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="space-y-3 overflow-hidden"
              >
                {conversationGroups.length > 0 ? (
                  conversationGroups.map((group, groupIndex) => (
                    <div key={groupIndex}>
                      <p className="text-[10px] uppercase tracking-wider text-gray-400 dark:text-white/40 px-2 mb-1">
                        {group.label}
                      </p>
                      <div className="space-y-0.5">
                        {group.conversations.map((conv) => (
                          <div
                            key={conv.id}
                            className="group relative"
                          >
                            <button
                              onClick={() => onSelectConversation?.(conv.id)}
                              className={cn(
                                'w-full flex items-start gap-2 px-2 py-1.5 rounded-lg text-left',
                                'transition-colors duration-150',
                                'text-gray-700 dark:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05] hover:text-gray-900 dark:hover:text-white/90'
                              )}
                            >
                              <MessageSquare className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                              <span className="text-sm truncate pr-5">{conv.title}</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteConversation?.(conv.id);
                              }}
                              className={cn(
                                'absolute right-1 top-1/2 -translate-y-1/2 p-1 rounded-md',
                                'opacity-0 group-hover:opacity-100',
                                'text-gray-400 dark:text-white/40 hover:text-red-500 dark:hover:text-red-400',
                                'hover:bg-gray-200 dark:hover:bg-white/10',
                                'transition-all duration-150'
                              )}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-gray-400 dark:text-white/40 px-2 py-1">
                    No conversations yet
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </section>

      </div>

      {/* Bottom section - always visible */}
      <div className="p-3 space-y-3 border-t border-gray-200 dark:border-white/[0.06]">
        {/* Memory Section */}
        <GlassPanel className="p-3" hover={false} animate={false}>
          <div className="flex items-center gap-2 mb-2">
            <Brain className="w-4 h-4 text-blue-500 dark:text-blue-400" />
            <span className="text-sm font-medium text-gray-800 dark:text-white/80">Memory</span>
          </div>
          <p className="text-xs text-gray-600 dark:text-white/50 mb-2">
            {memoryCount} items stored
          </p>
          <GlassButton variant="ghost" size="sm" className="w-full" onClick={onEditMemory}>
            <Settings className="w-3 h-3" />
            Edit Memory
          </GlassButton>
        </GlassPanel>
        {/* Settings button */}
        <GlassButton
          variant="ghost"
          className="w-full justify-start gap-2"
          onClick={onOpenSettings}
        >
          <Settings className="w-4 h-4" />
          Settings
        </GlassButton>
      </div>
    </aside>
  );
}
