'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Paperclip, Square, Users, Sparkles, ChevronDown, X, FileText, Image, File, Bot, Terminal } from 'lucide-react';
import { open } from '@tauri-apps/plugin-dialog';
import { readFile, stat } from '@tauri-apps/plugin-fs';
import { cn, generateId, formatBytes } from '@/lib/utils';
import { GlassButton, GlassTooltip } from '@/components/ui';
import { VoiceInput } from '@/components/voice';
import { KNOWN_FRAMEWORKS, type FrameworkId, type FileAttachment } from '@carbon/shared/types';

export interface InputAreaProps {
  onSend: (message: string, attachments?: FileAttachment[]) => void;
  onStop?: () => void;
  isLoading?: boolean;
  placeholder?: string;
  disabled?: boolean;
  collaborators?: number;
  onCollabClick?: () => void;
  currentModel?: string;
  onModelClick?: () => void;
  projectPath?: string;
  detectedFrameworks?: FrameworkId[];
  onLaunchAgent?: (framework: FrameworkId) => void;
}

// Helper to get short display name for model
function getModelDisplayName(modelId: string): string {
  const displayNames: Record<string, string> = {
    'claude-opus-4-5': 'Opus 4.5',
    'claude-sonnet-4-5': 'Sonnet 4.5',
    'claude-haiku-4-5': 'Haiku 4.5',
    'gpt-5': 'GPT-5',
    'gpt-5-1': 'GPT-5.1',
    'o4-mini': 'o4-mini',
    'gemini-3-pro': 'Gemini 3 Pro',
    'gemini-3-deepthink': 'Gemini 3 Deep',
    'ollama-local': 'Ollama',
  };
  return displayNames[modelId] || modelId;
}

// Helper to get mime type from file extension
function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  const mimeTypes: Record<string, string> = {
    // Text
    txt: 'text/plain',
    md: 'text/markdown',
    json: 'application/json',
    xml: 'application/xml',
    csv: 'text/csv',
    // Code
    js: 'text/javascript',
    ts: 'text/typescript',
    jsx: 'text/javascript',
    tsx: 'text/typescript',
    py: 'text/x-python',
    rs: 'text/x-rust',
    go: 'text/x-go',
    java: 'text/x-java',
    c: 'text/x-c',
    cpp: 'text/x-c++',
    h: 'text/x-c',
    hpp: 'text/x-c++',
    css: 'text/css',
    html: 'text/html',
    // Images
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    // Documents
    pdf: 'application/pdf',
  };
  return mimeTypes[ext] || 'application/octet-stream';
}

// Helper to check if file is a text file
function isTextFile(mimeType: string): boolean {
  return mimeType.startsWith('text/') ||
    mimeType === 'application/json' ||
    mimeType === 'application/xml';
}

// Helper to get icon for file type
function getFileIcon(mimeType: string) {
  if (mimeType.startsWith('image/')) return Image;
  if (isTextFile(mimeType)) return FileText;
  return File;
}

export function InputArea({
  onSend,
  onStop,
  isLoading = false,
  placeholder = 'Message Carbon...',
  disabled = false,
  collaborators = 0,
  onCollabClick,
  currentModel = 'claude-sonnet-4-5',
  onModelClick,
  projectPath,
  detectedFrameworks = [],
  onLaunchAgent,
}: InputAreaProps) {
  const [value, setValue] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [showAgentMenu, setShowAgentMenu] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const agentMenuRef = useRef<HTMLDivElement>(null);

  // Close agent menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (agentMenuRef.current && !agentMenuRef.current.contains(e.target as Node)) {
        setShowAgentMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
  }, [value]);

  const handleAttachFiles = useCallback(async () => {
    try {
      console.log('[Attachments] Opening file dialog...');
      const selected = await open({
        multiple: true,
        title: 'Select files to attach',
      });

      console.log('[Attachments] Selected:', selected);
      if (!selected) return;

      const files = Array.isArray(selected) ? selected : [selected];
      const newAttachments: FileAttachment[] = [];

      for (const filePath of files) {
        console.log('[Attachments] Processing file:', filePath);
        const fileName = filePath.split('/').pop() || filePath;
        const mimeType = getMimeType(fileName);

        // Get file stats for size
        const fileStats = await stat(filePath);
        const size = fileStats.size;
        console.log('[Attachments] File stats:', { fileName, size, mimeType });

        // Read content for text files (up to 100KB)
        let content: string | undefined;
        if (isTextFile(mimeType) && size < 100 * 1024) {
          try {
            const bytes = await readFile(filePath);
            content = new TextDecoder().decode(bytes);
            console.log('[Attachments] Read content, length:', content.length);
          } catch (e) {
            console.error('[Attachments] Failed to read content:', e);
          }
        }

        newAttachments.push({
          id: generateId(),
          name: fileName,
          path: filePath,
          size,
          mimeType,
          content,
        });
      }

      console.log('[Attachments] Adding attachments:', newAttachments);
      setAttachments((prev) => [...prev, ...newAttachments]);
    } catch (error) {
      console.error('[Attachments] Failed to attach files:', error);
    }
  }, []);

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const handleSend = useCallback(() => {
    if ((!value.trim() && attachments.length === 0) || disabled || isLoading) return;
    onSend(value.trim(), attachments.length > 0 ? attachments : undefined);
    setValue('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  }, [value, attachments, disabled, isLoading, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="p-4 border-t border-gray-200 dark:border-white/[0.06]">
      {/* Attachments preview - above input */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2 px-1">
          {attachments.map((attachment) => {
            const FileIcon = getFileIcon(attachment.mimeType);
            return (
              <div
                key={attachment.id}
                className={cn(
                  'flex items-center gap-2 px-3 py-2 rounded-xl',
                  'bg-white dark:bg-white/[0.05]',
                  'border border-gray-200 dark:border-white/[0.1]',
                  'text-sm text-gray-700 dark:text-white/80',
                  'shadow-sm'
                )}
              >
                <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-500/20">
                  <FileIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-medium truncate max-w-[180px]">{attachment.name}</span>
                  <span className="text-xs text-gray-400 dark:text-white/40">
                    {formatBytes(attachment.size)}
                  </span>
                </div>
                <button
                  onClick={() => removeAttachment(attachment.id)}
                  className="ml-1 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4 text-gray-400 hover:text-gray-600 dark:text-white/40 dark:hover:text-white/70" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div
        className={cn(
          'relative flex items-end gap-2',
          'bg-white dark:bg-white/[0.03] backdrop-blur-xl',
          'border border-gray-200 dark:border-white/[0.08] rounded-2xl',
          'p-2',
          'transition-all duration-200',
          'focus-within:border-blue-500/50 focus-within:ring-2 focus-within:ring-blue-500/20'
        )}
      >
        {/* Attachment button */}
        <GlassTooltip content="Attach files" side="top">
          <GlassButton
            variant="ghost"
            size="icon"
            className={cn(
              'h-9 w-9 flex-shrink-0',
              attachments.length > 0 && 'text-blue-500 dark:text-blue-400'
            )}
            disabled={disabled}
            onClick={handleAttachFiles}
          >
            <Paperclip className="w-4 h-4" />
          </GlassButton>
        </GlassTooltip>

        {/* Textarea */}
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={1}
          className={cn(
            'flex-1 bg-transparent resize-none',
            'text-sm text-gray-900 dark:text-white/90 placeholder:text-gray-400 dark:placeholder:text-white/30',
            'focus:outline-none',
            'min-h-[36px] max-h-[200px] py-2 px-2',
            'disabled:opacity-50'
          )}
        />

        {/* Voice input button */}
        <GlassTooltip content="Voice input" side="top">
          <VoiceInput
            onTranscription={(text) => {
              setValue((prev) => prev + (prev ? ' ' : '') + text);
            }}
            disabled={disabled || isLoading}
          />
        </GlassTooltip>

        {/* Send/Stop button */}
        {isLoading ? (
          <GlassTooltip content="Stop generation" side="top">
            <GlassButton
              variant="danger"
              size="icon"
              className="h-9 w-9 flex-shrink-0"
              onClick={onStop}
            >
              <Square className="w-4 h-4" />
            </GlassButton>
          </GlassTooltip>
        ) : (
          <GlassTooltip content="Send message (Enter)" side="top">
            <GlassButton
              variant="primary"
              size="icon"
              className="h-9 w-9 flex-shrink-0"
              onClick={handleSend}
              disabled={(!value.trim() && attachments.length === 0) || disabled}
              glow
            >
              <Send className="w-4 h-4" />
            </GlassButton>
          </GlassTooltip>
        )}
      </div>

      {/* Keyboard hint */}
      <div className="flex items-center justify-between mt-2 px-1">
        <div className="flex items-center gap-3">
          {/* Multiplayer button */}
          <GlassTooltip content={collaborators > 0 ? `${collaborators} collaborator(s) online` : 'Open collaboration panel'} side="top">
            <button
              onClick={onCollabClick}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors border',
                collaborators > 0
                  ? 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/30 hover:bg-blue-100 dark:hover:bg-blue-500/20'
                  : 'text-gray-700 dark:text-white/60 bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white/90'
              )}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="text-xs font-medium">Multiplayer</span>
              {collaborators > 0 && <span className="text-xs">({collaborators})</span>}
            </button>
          </GlassTooltip>
          {/* Coding Agent Launcher */}
          {detectedFrameworks.length > 0 && onLaunchAgent && (
            <div className="relative" ref={agentMenuRef}>
              <button
                onClick={() => setShowAgentMenu(!showAgentMenu)}
                className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors border',
                  'text-gray-700 dark:text-white/60 bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white/90'
                )}
              >
                <Bot className="w-3.5 h-3.5" />
                <span className="text-xs font-medium">Launch Agent</span>
                <ChevronDown
                  className={cn(
                    'w-3 h-3 transition-transform',
                    showAgentMenu && 'rotate-180'
                  )}
                />
              </button>

              <AnimatePresence>
                {showAgentMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 5, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 5, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className={cn(
                      'absolute bottom-full left-0 mb-2 z-50',
                      'min-w-[220px] py-1.5 rounded-xl',
                      'bg-gray-900/95 dark:bg-gray-900/98 backdrop-blur-xl',
                      'border border-white/[0.08]',
                      'shadow-xl shadow-black/30'
                    )}
                  >
                    <div className="px-3 py-2 border-b border-white/[0.06]">
                      <p className="text-xs font-medium text-white/70">Launch Coding Agent</p>
                      <p className="text-[10px] text-white/40 mt-0.5">
                        Opens in side panel
                      </p>
                    </div>

                    <div className="py-1">
                      {detectedFrameworks.map((framework) => {
                        const info = KNOWN_FRAMEWORKS[framework];
                        return (
                          <button
                            key={framework}
                            onClick={() => {
                              onLaunchAgent(framework);
                              setShowAgentMenu(false);
                            }}
                            className={cn(
                              'w-full flex items-center gap-3 px-3 py-2.5',
                              'hover:bg-white/[0.05] transition-colors',
                              'text-left'
                            )}
                          >
                            <div
                              className={cn(
                                'w-8 h-8 rounded-lg flex items-center justify-center',
                                framework === 'claude-code'
                                  ? 'bg-orange-500/20 text-orange-400'
                                  : 'bg-blue-500/20 text-blue-400'
                              )}
                            >
                              {framework === 'claude-code' ? (
                                <Sparkles className="w-4 h-4" />
                              ) : (
                                <Terminal className="w-4 h-4" />
                              )}
                            </div>
                            <div className="flex-1">
                              <p className="text-sm font-medium text-white/90">
                                {info?.displayName || framework}
                              </p>
                              <p className="text-[10px] text-white/40">
                                {info?.description || 'AI coding assistant'}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
          {/* Model selector button */}
          <GlassTooltip content="Select model" side="top">
            <button
              onClick={onModelClick}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-colors border text-gray-700 dark:text-white/60 bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/10 hover:text-gray-900 dark:hover:text-white/90"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="text-xs font-medium">{getModelDisplayName(currentModel)}</span>
              <ChevronDown className="w-3 h-3" />
            </button>
          </GlassTooltip>
          <p className="text-[10px] text-gray-400 dark:text-white/30">
            Press Enter to send, Shift+Enter for new line
          </p>
        </div>
        <p className="text-[10px] text-gray-400 dark:text-white/30">
          <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10 font-mono">⌘</kbd>
          <kbd className="px-1 py-0.5 rounded bg-gray-100 dark:bg-white/10 font-mono ml-0.5">⏎</kbd>
          <span className="ml-1">to send</span>
        </p>
      </div>
    </div>
  );
}
