'use client';

import { FolderOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/stores/projectStore';
import { FileTree } from './FileTree';
import { CodeEditor } from './CodeEditor';

export function FileExplorer() {
  const { projects, activeProjectId } = useProjectStore();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  if (!activeProject) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <FolderOpen className="w-12 h-12 text-gray-300 dark:text-white/20 mx-auto mb-3" />
          <p className="text-gray-500 dark:text-white/50 text-sm">
            No project selected
          </p>
          <p className="text-gray-400 dark:text-white/30 text-xs mt-1">
            Select a project from the sidebar to view files
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* File tree */}
      <div
        className={cn(
          'w-60 flex-shrink-0 border-r border-gray-200 dark:border-white/[0.06]',
          'bg-gray-50 dark:bg-white/[0.02]'
        )}
      >
        <FileTree projectPath={activeProject.path} projectName={activeProject.name} />
      </div>

      {/* Code editor */}
      <CodeEditor />
    </div>
  );
}
