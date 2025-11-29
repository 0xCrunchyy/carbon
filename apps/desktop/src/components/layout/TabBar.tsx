'use client';

import { motion } from 'framer-motion';
import { MessageSquare, FolderTree, Terminal, Image, Bot } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { MainTab } from '@/stores/layoutStore';

interface Tab {
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const tabs: Tab[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'files', label: 'Files', icon: FolderTree },
  { id: 'terminal', label: 'Terminal', icon: Terminal },
  { id: 'generate', label: 'Generate', icon: Image },
  { id: 'agents', label: 'Agents', icon: Bot },
];

export interface TabBarProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
}

export function TabBar({ activeTab, onTabChange }: TabBarProps) {
  return (
    <div
      className={cn(
        'flex items-center gap-1 px-2 py-1.5',
        'bg-white/50 dark:bg-white/[0.02]',
        'border-b border-gray-200 dark:border-white/[0.06]'
      )}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={cn(
              'relative flex items-center gap-2 px-3 py-1.5 rounded-lg',
              'text-sm font-medium transition-colors',
              isActive
                ? 'text-gray-900 dark:text-white'
                : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
            )}
          >
            <Icon className="w-4 h-4" />
            <span>{tab.label}</span>

            {/* Active indicator */}
            {isActive && (
              <motion.div
                layoutId="activeTab"
                className="absolute inset-0 bg-gray-100 dark:bg-white/[0.08] rounded-lg -z-10"
                transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
