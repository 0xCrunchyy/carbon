'use client';

import { useCallback, useEffect, useRef } from 'react';
import Editor, { type OnMount, type OnChange } from '@monaco-editor/react';
import { X, Circle } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { cn } from '@/lib/utils';
import { useFileStore } from '@/stores/fileStore';
import { useSettingsStore } from '@/stores/settingsStore';

export function CodeEditor() {
  const { openFiles, activeFilePath, setActiveFile, closeFile, updateFileContent, markFileSaved } =
    useFileStore();
  const { theme } = useSettingsStore();
  const editorRef = useRef<any>(null);

  const activeFile = openFiles.find((f) => f.path === activeFilePath);

  const handleEditorMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  const handleEditorChange: OnChange = (value) => {
    if (activeFilePath && value !== undefined) {
      updateFileContent(activeFilePath, value);
    }
  };

  // Save file with Cmd/Ctrl+S
  useEffect(() => {
    const handleKeyDown = async (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        if (activeFile?.isDirty) {
          try {
            await invoke('write_file', {
              path: activeFile.path,
              content: activeFile.content,
            });
            markFileSaved(activeFile.path);
          } catch (error) {
            console.error('Failed to save file:', error);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeFile, markFileSaved]);

  if (openFiles.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-white/[0.01]">
        <div className="text-center">
          <p className="text-gray-400 dark:text-white/30 text-sm">
            Select a file to edit
          </p>
          <p className="text-gray-300 dark:text-white/20 text-xs mt-1">
            Use Cmd+S to save
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-white dark:bg-[#1e1e1e]">
      {/* File tabs */}
      <div
        className={cn(
          'flex items-center gap-0.5 px-2 py-1',
          'bg-gray-100 dark:bg-[#252526]',
          'border-b border-gray-200 dark:border-[#3c3c3c]',
          'overflow-x-auto'
        )}
      >
        {openFiles.map((file) => (
          <button
            key={file.path}
            onClick={() => setActiveFile(file.path)}
            className={cn(
              'group flex items-center gap-1.5 px-3 py-1.5 rounded-t-md',
              'text-xs transition-colors',
              file.path === activeFilePath
                ? 'bg-white dark:bg-[#1e1e1e] text-gray-800 dark:text-white'
                : 'text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-[#2d2d2d]'
            )}
          >
            {file.isDirty && (
              <Circle className="w-2 h-2 fill-current text-blue-500" />
            )}
            <span className="max-w-[120px] truncate">{file.name}</span>
            <span
              onClick={(e) => {
                e.stopPropagation();
                closeFile(file.path);
              }}
              className={cn(
                'p-0.5 rounded hover:bg-gray-300 dark:hover:bg-gray-600',
                'opacity-0 group-hover:opacity-100 transition-opacity'
              )}
            >
              <X className="w-3 h-3" />
            </span>
          </button>
        ))}
      </div>

      {/* Editor */}
      {activeFile && (
        <div className="flex-1">
          <Editor
            height="100%"
            language={activeFile.language}
            value={activeFile.content}
            theme={theme === 'dark' ? 'vs-dark' : 'light'}
            onChange={handleEditorChange}
            onMount={handleEditorMount}
            options={{
              fontSize: 13,
              fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, monospace",
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              lineNumbers: 'on',
              renderLineHighlight: 'line',
              tabSize: 2,
              insertSpaces: true,
              automaticLayout: true,
              padding: { top: 8, bottom: 8 },
            }}
          />
        </div>
      )}
    </div>
  );
}
