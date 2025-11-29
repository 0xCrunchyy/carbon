'use client';

import { useEffect } from 'react';
import { FolderOpen, RefreshCw } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { cn } from '@/lib/utils';
import { useFileStore, type FileInfo } from '@/stores/fileStore';
import { FileTreeItem } from './FileTreeItem';

interface FileTreeProps {
  projectPath: string;
  projectName: string;
}

export function FileTree({ projectPath, projectName }: FileTreeProps) {
  const {
    directoryContents,
    loadingDirs,
    setDirectoryContents,
    setLoadingDir,
    expandedDirs,
    collapseAllDirs,
  } = useFileStore();

  const rootContents = directoryContents[projectPath] || [];
  const isLoading = loadingDirs.includes(projectPath);

  // Load root directory on mount or when project changes
  useEffect(() => {
    const loadRoot = async () => {
      if (!directoryContents[projectPath]) {
        setLoadingDir(projectPath, true);
        try {
          const contents = await invoke<FileInfo[]>('list_directory', { path: projectPath });
          setDirectoryContents(projectPath, contents);
        } catch (error) {
          console.error('Failed to load project directory:', error);
        } finally {
          setLoadingDir(projectPath, false);
        }
      }
    };

    loadRoot();
  }, [projectPath, directoryContents, setDirectoryContents, setLoadingDir]);

  const handleRefresh = async () => {
    collapseAllDirs();
    setLoadingDir(projectPath, true);
    try {
      const contents = await invoke<FileInfo[]>('list_directory', { path: projectPath });
      setDirectoryContents(projectPath, contents);
    } catch (error) {
      console.error('Failed to refresh directory:', error);
    } finally {
      setLoadingDir(projectPath, false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className={cn(
          'flex items-center justify-between px-3 py-2',
          'border-b border-gray-200 dark:border-white/[0.06]',
          'bg-gray-50 dark:bg-white/[0.02]'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <FolderOpen className="w-4 h-4 text-yellow-500 dark:text-yellow-400 flex-shrink-0" />
          <span className="text-xs font-medium text-gray-700 dark:text-white/70 truncate">
            {projectName}
          </span>
        </div>
        <button
          onClick={handleRefresh}
          disabled={isLoading}
          className={cn(
            'p-1 rounded-md transition-colors',
            'text-gray-400 dark:text-white/40',
            'hover:text-gray-600 dark:hover:text-white/60',
            'hover:bg-gray-100 dark:hover:bg-white/[0.05]',
            'disabled:opacity-50'
          )}
        >
          <RefreshCw className={cn('w-3.5 h-3.5', isLoading && 'animate-spin')} />
        </button>
      </div>

      {/* Tree content */}
      <div className="flex-1 overflow-y-auto py-1">
        {isLoading && rootContents.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <div className="w-5 h-5 border-2 border-gray-300 dark:border-white/30 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : rootContents.length > 0 ? (
          rootContents.map((file) => (
            <FileTreeItem key={file.path} file={file} depth={0} />
          ))
        ) : (
          <div className="px-3 py-4 text-xs text-gray-400 dark:text-white/40 text-center">
            Empty directory
          </div>
        )}
      </div>
    </div>
  );
}
