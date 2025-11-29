'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Key,
  Cpu,
  Palette,
  Shield,
  Sliders,
  Terminal,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassModal, GlassButton, GlassPanel } from '@/components/ui';
import { ApiKeysPanel } from './ApiKeysPanel';
import { ModelsPanel } from './ModelsPanel';
import { AppearancePanel } from './AppearancePanel';
import { FrameworksPanel } from './FrameworksPanel';

export type SettingsTab = 'api-keys' | 'models' | 'frameworks' | 'appearance' | 'privacy' | 'behavior';

const tabs: { id: SettingsTab; label: string; icon: typeof Key }[] = [
  { id: 'api-keys', label: 'API Keys', icon: Key },
  { id: 'models', label: 'Models', icon: Cpu },
  { id: 'frameworks', label: 'Frameworks', icon: Terminal },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'privacy', label: 'Privacy', icon: Shield },
  { id: 'behavior', label: 'Behavior', icon: Sliders },
];

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
}

export function SettingsModal({ isOpen, onClose, initialTab = 'api-keys' }: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Update active tab when initialTab changes (e.g., when opening from model selector)
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  return (
    <GlassModal
      isOpen={isOpen}
      onClose={onClose}
      size="full"
      showCloseButton={false}
    >
      <div className="flex h-[70vh]">
        {/* Sidebar */}
        <div className="w-48 flex-shrink-0 border-r border-black/[0.06] dark:border-white/[0.06] pr-4 mr-4">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-black/90 dark:text-white/90">Settings</h2>
            <GlassButton
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-7 w-7"
            >
              <X className="w-4 h-4" />
            </GlassButton>
          </div>

          <nav className="space-y-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-left',
                  'transition-colors duration-150',
                  activeTab === tab.id
                    ? 'bg-blue-500/20 text-blue-500 dark:text-blue-400'
                    : 'text-black/60 dark:text-white/60 hover:bg-black/[0.05] dark:hover:bg-white/[0.05] hover:text-black/90 dark:hover:text-white/90'
                )}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.15 }}
            >
              {activeTab === 'api-keys' && <ApiKeysPanel />}
              {activeTab === 'models' && <ModelsPanel />}
              {activeTab === 'frameworks' && <FrameworksPanel />}
              {activeTab === 'appearance' && <AppearancePanel />}
              {activeTab === 'privacy' && <PrivacyPanel />}
              {activeTab === 'behavior' && <BehaviorPanel />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </GlassModal>
  );
}

function PrivacyPanel() {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-black/90 dark:text-white/90 mb-1">Privacy Mode</h3>
        <p className="text-sm text-black/50 dark:text-white/50 mb-4">
          Control how your data is processed and stored.
        </p>
      </div>

      <div className="space-y-3">
        <PrivacyOption
          title="Standard"
          description="Use cloud models (Anthropic, OpenAI, etc.). Memory stored locally, queries sent to APIs."
          selected={true}
        />
        <PrivacyOption
          title="Local Only"
          description="Use Ollama/LM Studio models exclusively. Zero data leaves your machine."
          selected={false}
        />
        <PrivacyOption
          title="Air-Gapped"
          description="Complete network isolation. Disables web fetch, collaboration, and updates."
          selected={false}
        />
      </div>

      <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06]">
        <h4 className="text-sm font-medium text-black/90 dark:text-white/90 mb-3">Data Storage</h4>
        <div className="space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" className="sr-only peer" />
            <div className="w-5 h-5 rounded border-2 border-gray-300 dark:border-white/30 peer-checked:bg-blue-500 peer-checked:border-blue-500 flex items-center justify-center transition-colors">
              <motion.svg
                className="w-3 h-3 text-white opacity-0 peer-checked:opacity-100"
                viewBox="0 0 12 12"
              >
                <path
                  d="M2 6l3 3 5-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
              </motion.svg>
            </div>
            <span className="text-sm text-black/70 dark:text-white/70">Encrypt memory database at rest</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" className="sr-only peer" />
            <div className="w-5 h-5 rounded border-2 border-black/30 dark:border-white/30 peer-checked:bg-blue-500 peer-checked:border-blue-500 flex items-center justify-center transition-colors" />
            <span className="text-sm text-black/70 dark:text-white/70">Clear conversation history on app close</span>
          </label>
        </div>
      </div>
    </div>
  );
}

function PrivacyOption({
  title,
  description,
  selected,
}: {
  title: string;
  description: string;
  selected: boolean;
}) {
  return (
    <button
      className={cn(
        'w-full p-4 rounded-xl text-left transition-colors',
        'border',
        selected
          ? 'bg-blue-500/10 border-blue-500/30'
          : 'bg-black/[0.02] dark:bg-white/[0.02] border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.05] dark:hover:bg-white/[0.05]'
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5',
            selected ? 'border-blue-500 bg-blue-500' : 'border-black/30 dark:border-white/30'
          )}
        >
          {selected && <div className="w-2 h-2 rounded-full bg-white" />}
        </div>
        <div>
          <p className="text-sm font-medium text-black/90 dark:text-white/90">{title}</p>
          <p className="text-xs text-black/50 dark:text-white/50 mt-1">{description}</p>
        </div>
      </div>
    </button>
  );
}

function BehaviorPanel() {
  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-black/90 dark:text-white/90 mb-1">Behavior</h3>
        <p className="text-sm text-black/50 dark:text-white/50 mb-4">
          Customize how Carbon behaves during interactions.
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <h4 className="text-sm font-medium text-black/90 dark:text-white/90 mb-3">Auto-Approve Tools</h4>
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span className="text-sm text-black/70 dark:text-white/70">File reads</span>
              <input
                type="checkbox"
                defaultChecked
                className="sr-only peer"
              />
              <div className="w-10 h-6 bg-gray-200 dark:bg-white/10 rounded-full peer-checked:bg-blue-500 relative transition-colors">
                <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow peer-checked:left-5 transition-all" />
              </div>
            </label>
            <label className="flex items-center justify-between">
              <span className="text-sm text-black/70 dark:text-white/70">File writes</span>
              <input type="checkbox" className="sr-only peer" />
              <div className="w-10 h-6 bg-gray-200 dark:bg-white/10 rounded-full peer-checked:bg-blue-500 relative transition-colors">
                <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow peer-checked:left-5 transition-all" />
              </div>
            </label>
          </div>
        </div>

        <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06]">
          <h4 className="text-sm font-medium text-black/90 dark:text-white/90 mb-3">Display</h4>
          <div className="space-y-3">
            <label className="flex items-center justify-between">
              <span className="text-sm text-black/70 dark:text-white/70">Show thinking process</span>
              <input
                type="checkbox"
                defaultChecked
                className="sr-only peer"
              />
              <div className="w-10 h-6 bg-gray-200 dark:bg-white/10 rounded-full peer-checked:bg-blue-500 relative transition-colors">
                <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow peer-checked:left-5 transition-all" />
              </div>
            </label>
            <label className="flex items-center justify-between">
              <span className="text-sm text-black/70 dark:text-white/70">Stream responses</span>
              <input
                type="checkbox"
                defaultChecked
                className="sr-only peer"
              />
              <div className="w-10 h-6 bg-gray-200 dark:bg-white/10 rounded-full peer-checked:bg-blue-500 relative transition-colors">
                <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow peer-checked:left-5 transition-all" />
              </div>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
