'use client';

import { useState, useEffect } from 'react';
import { Check, Terminal, ExternalLink, AlertCircle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassBadge } from '@/components/ui';
import { useSettingsStore } from '@/stores/settingsStore';
import { KNOWN_FRAMEWORKS, type FrameworkId } from '@carbon/shared/types';
import { invoke } from '@tauri-apps/api/core';

// Convert KNOWN_FRAMEWORKS to array format for display
const frameworks = Object.values(KNOWN_FRAMEWORKS).map((framework) => ({
  id: framework.id,
  name: framework.displayName,
  description: framework.description,
  command: framework.command,
  website: framework.website,
  requiresApiKey: framework.requiresApiKey,
  installCommand: framework.installCommand,
}));

export function FrameworksPanel() {
  const { selectedFramework, setSelectedFramework } = useSettingsStore();
  const [installedFrameworks, setInstalledFrameworks] = useState<Record<FrameworkId, boolean>>({
    'none': true,
    'claude-code': false,
    'gemini-cli': false,
  });
  const [checking, setChecking] = useState(true);

  // Check which frameworks are installed
  useEffect(() => {
    const checkInstalled = async () => {
      setChecking(true);
      const results: Record<FrameworkId, boolean> = {
        'none': true,
        'claude-code': false,
        'gemini-cli': false,
      };

      for (const framework of frameworks) {
        if (framework.id === 'none') continue;
        try {
          const isInstalled = await invoke<boolean>('check_framework_installed', {
            command: framework.command,
          });
          results[framework.id as FrameworkId] = isInstalled;
        } catch {
          // If check fails, assume not installed
          results[framework.id as FrameworkId] = false;
        }
      }

      setInstalledFrameworks(results);
      setChecking(false);
    };

    checkInstalled();
  }, []);

  const handleSelectFramework = (frameworkId: FrameworkId) => {
    if (frameworkId === 'none') {
      setSelectedFramework({
        framework: 'none',
        enabled: false,
      });
    } else {
      setSelectedFramework({
        framework: frameworkId,
        enabled: true,
      });
    }
  };

  const currentFramework = selectedFramework.framework;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-medium text-gray-900 dark:text-white/90 mb-1">Framework Selection</h3>
        <p className="text-sm text-gray-500 dark:text-white/50 mb-4">
          Choose an AI coding CLI to power your conversations. When enabled, messages will be routed through the selected framework.
        </p>
      </div>

      {/* Framework list */}
      <div className="space-y-2">
        {frameworks.map((framework) => {
          const isInstalled = installedFrameworks[framework.id as FrameworkId];
          const isSelected = currentFramework === framework.id;
          const isDisabled = !isInstalled && framework.id !== 'none';

          return (
            <button
              key={framework.id}
              onClick={() => !isDisabled && handleSelectFramework(framework.id as FrameworkId)}
              disabled={isDisabled}
              className={cn(
                'w-full p-4 rounded-xl text-left transition-all',
                'border',
                isSelected
                  ? 'bg-blue-500/10 border-blue-500/30'
                  : isDisabled
                  ? 'bg-gray-50/50 dark:bg-white/[0.01] border-gray-200 dark:border-white/[0.04] opacity-60 cursor-not-allowed'
                  : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.08] hover:bg-gray-100 dark:hover:bg-white/[0.05]'
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-gray-500 dark:text-white/50" />
                    <span className="text-sm font-medium text-gray-900 dark:text-white/90">
                      {framework.name}
                    </span>
                    {framework.id !== 'none' && (
                      <>
                        {checking ? (
                          <GlassBadge variant="default" size="sm">
                            <Loader2 className="w-3 h-3 animate-spin mr-1" />
                            Checking
                          </GlassBadge>
                        ) : isInstalled ? (
                          <GlassBadge variant="success" size="sm">
                            Installed
                          </GlassBadge>
                        ) : (
                          <GlassBadge variant="warning" size="sm">
                            Not Installed
                          </GlassBadge>
                        )}
                      </>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 dark:text-white/50 mt-1 ml-6">{framework.description}</p>

                  {/* Install hint for non-installed frameworks */}
                  {!isInstalled && framework.id !== 'none' && framework.installCommand && (
                    <div className="flex items-center gap-2 mt-2 ml-6">
                      <AlertCircle className="w-3 h-3 text-amber-500" />
                      <span className="text-[10px] text-amber-600 dark:text-amber-400">
                        Install with: <code className="px-1 py-0.5 bg-amber-100 dark:bg-amber-500/20 rounded">{framework.installCommand}</code>
                      </span>
                    </div>
                  )}

                  {/* Website link */}
                  {framework.website && (
                    <a
                      href={framework.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-[10px] text-blue-500 hover:text-blue-600 mt-2 ml-6"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Learn more
                    </a>
                  )}
                </div>

                {/* Selection indicator */}
                <div
                  className={cn(
                    'w-5 h-5 rounded-full border-2 flex items-center justify-center',
                    isSelected
                      ? 'border-blue-500 bg-blue-500'
                      : 'border-gray-300 dark:border-white/30'
                  )}
                >
                  {isSelected && (
                    <Check className="w-3 h-3 text-white" />
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Info about current selection */}
      {selectedFramework.enabled && selectedFramework.framework !== 'none' && (
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30">
          <div className="flex items-start gap-3">
            <Terminal className="w-5 h-5 text-blue-500 mt-0.5" />
            <div>
              <h4 className="text-sm font-medium text-blue-900 dark:text-blue-200">
                {KNOWN_FRAMEWORKS[selectedFramework.framework].displayName} Active
              </h4>
              <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                Your messages will be processed by {KNOWN_FRAMEWORKS[selectedFramework.framework].displayName}.
                Tool usage, file operations, and responses will be handled by the framework's agent.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
