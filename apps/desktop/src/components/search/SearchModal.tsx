'use client';

import { useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Search,
  MessageSquare,
  Brain,
  Folder,
  Globe,
  FileText,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassModal, GlassButton, GlassInput } from '@/components/ui';
import { useSearchStore, type SearchResult, type SearchScope, type FileType } from '@/stores/searchStore';
import { useProjectStore } from '@/stores/projectStore';

export interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onResultClick?: (result: SearchResult) => void;
}

const scopeOptions: { value: SearchScope; label: string; icon: React.ElementType }[] = [
  { value: 'all', label: 'All', icon: Globe },
  { value: 'global', label: 'Global', icon: Globe },
  { value: 'project', label: 'Project', icon: Folder },
  { value: 'conversation', label: 'Conversation', icon: MessageSquare },
];

const fileTypeOptions: { value: FileType; label: string; icon: React.ElementType }[] = [
  { value: 'all', label: 'All', icon: FileText },
  { value: 'conversations', label: 'Conversations', icon: MessageSquare },
  { value: 'memories', label: 'Memories', icon: Brain },
];

export function SearchModal({ isOpen, onClose, onResultClick }: SearchModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const {
    query,
    scope,
    fileType,
    results,
    isSearching,
    error,
    setQuery,
    setScope,
    setFileType,
    search,
    clearSearch,
  } = useSearchStore();

  const { activeProjectId, projects } = useProjectStore();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  // Debounced search
  useEffect(() => {
    if (!isOpen) return;

    const timer = setTimeout(() => {
      if (query.trim()) {
        search(activeProject?.path);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, scope, fileType, isOpen, activeProject?.path, search]);

  const handleClose = useCallback(() => {
    clearSearch();
    onClose();
  }, [clearSearch, onClose]);

  const handleResultClick = useCallback(
    (result: SearchResult) => {
      onResultClick?.(result);
      handleClose();
    },
    [onResultClick, handleClose]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    },
    [handleClose]
  );

  // Get result type icon and label
  const getResultMeta = (result: SearchResult) => {
    if (result.conversation_id) {
      return { icon: MessageSquare, label: 'Conversation', color: 'text-blue-500' };
    }
    if (result.memory_type) {
      return { icon: Brain, label: result.memory_type, color: 'text-purple-500' };
    }
    return { icon: FileText, label: 'File', color: 'text-gray-500' };
  };

  // Format file path for display
  const formatPath = (result: SearchResult) => {
    const parts = result.file_path.split('/');
    // Show last 3 parts of path
    return parts.slice(-3).join('/');
  };

  return (
    <GlassModal isOpen={isOpen} onClose={handleClose} size="xl" showCloseButton={false}>
      <div className="flex flex-col h-[70vh]" onKeyDown={handleKeyDown}>
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <Search className="w-5 h-5 text-blue-500 dark:text-blue-400" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white/90">
              Search Memory
            </h2>
          </div>
          <GlassButton variant="ghost" size="icon" onClick={handleClose} className="h-7 w-7">
            <X className="w-4 h-4" />
          </GlassButton>
        </div>

        {/* Search input */}
        <div className="mb-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-white/40" />
            <GlassInput
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations, memories, and more..."
              className="pl-10 pr-10"
            />
            {isSearching && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 dark:text-white/40 animate-spin" />
            )}
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-4 mb-4">
          {/* Scope filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 dark:text-white/50">Scope:</span>
            <div className="flex gap-1">
              {scopeOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.value}
                    onClick={() => setScope(option.value)}
                    className={cn(
                      'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors',
                      scope === option.value
                        ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                        : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
                    )}
                  >
                    <Icon className="w-3 h-3" />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* File type filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500 dark:text-white/50">Type:</span>
            <div className="flex gap-1">
              {fileTypeOptions.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.value}
                    onClick={() => setFileType(option.value)}
                    className={cn(
                      'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors',
                      fileType === option.value
                        ? 'bg-blue-500/20 text-blue-600 dark:text-blue-400'
                        : 'text-gray-500 dark:text-white/50 hover:text-gray-700 dark:hover:text-white/70 hover:bg-gray-100 dark:hover:bg-white/[0.05]'
                    )}
                  >
                    <Icon className="w-3 h-3" />
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto">
          {/* Error state */}
          {error && (
            <div className="flex items-center gap-2 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span className="text-sm">{error}</span>
            </div>
          )}

          {/* Empty state */}
          {!error && !isSearching && query && results.length === 0 && (
            <div className="text-center py-12">
              <Search className="w-10 h-10 text-gray-300 dark:text-white/20 mx-auto mb-3" />
              <p className="text-sm text-gray-500 dark:text-white/50">No results found</p>
              <p className="text-xs text-gray-400 dark:text-white/30 mt-1">
                Try a different search term or adjust filters
              </p>
            </div>
          )}

          {/* Initial state */}
          {!error && !query && (
            <div className="text-center py-12">
              <Search className="w-10 h-10 text-gray-300 dark:text-white/20 mx-auto mb-3" />
              <p className="text-sm text-gray-500 dark:text-white/50">
                Search through your conversations and memories
              </p>
              <p className="text-xs text-gray-400 dark:text-white/30 mt-1">
                Use regex patterns for advanced search
              </p>
            </div>
          )}

          {/* Results list */}
          <AnimatePresence mode="popLayout">
            {results.map((result, index) => {
              const meta = getResultMeta(result);
              const Icon = meta.icon;

              return (
                <motion.button
                  key={`${result.file_path}-${result.line_number}-${index}`}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ delay: index * 0.02 }}
                  onClick={() => handleResultClick(result)}
                  className="w-full text-left p-3 rounded-xl bg-gray-50 dark:bg-white/[0.02] border border-gray-200 dark:border-white/[0.06] hover:bg-gray-100 dark:hover:bg-white/[0.04] transition-colors mb-2"
                >
                  <div className="flex items-start gap-3">
                    <Icon className={cn('w-4 h-4 mt-0.5 flex-shrink-0', meta.color)} />
                    <div className="flex-1 min-w-0">
                      {/* Content preview */}
                      <p className="text-sm text-gray-700 dark:text-white/80 line-clamp-2">
                        {result.line_content}
                      </p>

                      {/* Metadata */}
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span
                          className={cn(
                            'text-[10px] px-1.5 py-0.5 rounded',
                            'bg-gray-200 dark:bg-white/10',
                            'text-gray-600 dark:text-white/60'
                          )}
                        >
                          {meta.label}
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-white/30">
                          Line {result.line_number}
                        </span>
                        <span className="text-[10px] text-gray-400 dark:text-white/30 truncate max-w-[200px]">
                          {formatPath(result)}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="mt-4 pt-4 border-t border-gray-200 dark:border-white/[0.06]">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-400 dark:text-white/30">
              {results.length > 0
                ? `${results.length} result${results.length === 1 ? '' : 's'} found`
                : 'Search uses grep patterns (regex supported)'}
            </p>
            <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-white/30">
              <kbd className="px-1.5 py-0.5 rounded bg-gray-200 dark:bg-white/10 font-mono text-[10px]">
                Esc
              </kbd>
              <span>to close</span>
            </div>
          </div>
        </div>
      </div>
    </GlassModal>
  );
}
