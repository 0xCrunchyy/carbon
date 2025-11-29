'use client';

import { memo, useCallback } from 'react';
import {
  ChevronRight,
  ChevronDown,
  File,
  Folder,
  FolderOpen,
  FileCode,
  FileJson,
  FileText,
  Image,
  Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useFileStore, detectLanguage, type FileInfo, type OpenFile } from '@/stores/fileStore';
import { invoke } from '@tauri-apps/api/core';

// Get icon for file type
function getFileIcon(name: string, is_dir: boolean, isExpanded: boolean) {
  if (is_dir) {
    return isExpanded ? FolderOpen : Folder;
  }

  const ext = name.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'ts':
    case 'tsx':
    case 'js':
    case 'jsx':
    case 'py':
    case 'rs':
    case 'go':
    case 'java':
    case 'c':
    case 'cpp':
    case 'h':
    case 'hpp':
    case 'rb':
    case 'php':
    case 'swift':
    case 'kt':
      return FileCode;
    case 'json':
      return FileJson;
    case 'md':
    case 'txt':
    case 'yaml':
    case 'yml':
    case 'toml':
      return FileText;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'svg':
    case 'webp':
      return Image;
    default:
      return File;
  }
}

interface FileTreeItemProps {
  file: FileInfo;
  depth: number;
}

function FileTreeItemComponent({ file, depth }: FileTreeItemProps) {
  const expandedDirs = useFileStore((s) => s.expandedDirs);
  const directoryContents = useFileStore((s) => s.directoryContents);
  const loadingDirs = useFileStore((s) => s.loadingDirs);
  const activeFilePath = useFileStore((s) => s.activeFilePath);
  const toggleDir = useFileStore((s) => s.toggleDir);
  const setDirectoryContents = useFileStore((s) => s.setDirectoryContents);
  const setLoadingDir = useFileStore((s) => s.setLoadingDir);
  const openFile = useFileStore((s) => s.openFile);

  const isExpanded = expandedDirs.includes(file.path);
  const isLoading = loadingDirs.includes(file.path);
  const children = directoryContents[file.path] || [];
  const Icon = getFileIcon(file.name, file.is_dir, isExpanded);
  const isActive = activeFilePath === file.path;

  const handleClick = useCallback(async () => {
    if (file.is_dir) {
      // Toggle expansion
      toggleDir(file.path);

      // Load contents if not already loaded and expanding
      if (!isExpanded && !directoryContents[file.path]) {
        setLoadingDir(file.path, true);
        try {
          const contents = await invoke<FileInfo[]>('list_directory', { path: file.path });
          setDirectoryContents(file.path, contents);
        } catch (error) {
          console.error('Failed to load directory:', error);
        } finally {
          setLoadingDir(file.path, false);
        }
      }
    } else {
      // Open file in editor
      try {
        const result = await invoke<{ path: string; content: string; language?: string }>('read_file', {
          path: file.path,
        });

        const openFileData: OpenFile = {
          path: file.path,
          name: file.name,
          content: result.content,
          language: result.language || detectLanguage(file.name),
          isDirty: false,
          originalContent: result.content,
        };

        openFile(openFileData);
      } catch (error) {
        console.error('Failed to open file:', error);
      }
    }
  }, [file.path, file.name, file.is_dir, isExpanded, toggleDir, directoryContents, setDirectoryContents, setLoadingDir, openFile]);

  return (
    <div>
      <button
        onClick={handleClick}
        className={cn(
          'w-full flex items-center gap-1.5 py-1 px-2 text-left text-sm',
          'hover:bg-gray-100 dark:hover:bg-white/[0.05] transition-colors',
          'rounded-md',
          isActive && !file.is_dir && 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
        )}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        {file.is_dir && (
          <span className="w-4 h-4 flex items-center justify-center flex-shrink-0">
            {isLoading ? (
              <Loader2 className="w-3 h-3 text-gray-400 dark:text-white/40 animate-spin" />
            ) : isExpanded ? (
              <ChevronDown className="w-3 h-3 text-gray-400 dark:text-white/40" />
            ) : (
              <ChevronRight className="w-3 h-3 text-gray-400 dark:text-white/40" />
            )}
          </span>
        )}
        {!file.is_dir && <span className="w-4" />}

        <Icon
          className={cn(
            'w-4 h-4 flex-shrink-0',
            file.is_dir
              ? 'text-yellow-500 dark:text-yellow-400'
              : 'text-gray-400 dark:text-white/40'
          )}
        />

        <span className="truncate text-gray-700 dark:text-white/70">{file.name}</span>
      </button>

      {/* Children - no animation for performance */}
      {file.is_dir && isExpanded && children.length > 0 && (
        <div>
          {children.map((child) => (
            <FileTreeItem key={child.path} file={child} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export const FileTreeItem = memo(FileTreeItemComponent);
