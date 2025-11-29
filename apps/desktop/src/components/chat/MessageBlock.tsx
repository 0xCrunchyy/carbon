'use client';

import { motion } from 'framer-motion';
import ReactMarkdown from 'react-markdown';
import { FileText, Image, File } from 'lucide-react';
import { cn, formatBytes } from '@/lib/utils';
import { GlassPanel } from '@/components/ui';
import { CodeBlock } from './CodeBlock';
import { ThinkingBlock } from './ThinkingBlock';
import { ToolCallBlock } from './ToolCallBlock';
import type { Message, FileAttachment } from '@carbon/shared/types';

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

function AttachmentChip({ attachment }: { attachment: FileAttachment }) {
  const FileIcon = getFileIcon(attachment.mimeType);

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 px-2 py-1 rounded-lg',
        'bg-white/5 border border-white/10',
        'text-xs text-white/70'
      )}
    >
      <FileIcon className="w-3.5 h-3.5 flex-shrink-0" />
      <span className="max-w-[150px] truncate">{attachment.name}</span>
      <span className="text-white/40">{formatBytes(attachment.size)}</span>
    </div>
  );
}

export interface MessageBlockProps {
  message: Message;
  isStreaming?: boolean;
}

export function MessageBlock({ message, isStreaming = false }: MessageBlockProps) {
  const isUser = message.role === 'user';
  const isAssistant = message.role === 'assistant';

  return (
    <motion.div
      className={cn(
        'flex gap-4 px-6 py-4',
        isUser ? 'justify-end' : 'justify-start'
      )}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
    >
      {/* Avatar for assistant */}
      {isAssistant && (
        <div
          className={cn(
            'w-8 h-8 rounded-full flex-shrink-0',
            'bg-gradient-to-br from-blue-500 to-blue-600',
            'flex items-center justify-center',
            'shadow-lg shadow-blue-500/25'
          )}
        >
          <span className="text-xs font-bold text-white">C</span>
        </div>
      )}

      {/* Message content */}
      <div className={cn('max-w-[80%]', isUser && 'text-right')}>
        <GlassPanel
          className={cn(
            'px-4 py-3',
            isUser && 'bg-blue-500/20 border-blue-500/30'
          )}
          glow={isStreaming}
          animate={false}
          hover={false}
        >
          {/* Thinking block */}
          {message.thinking && (
            <ThinkingBlock content={message.thinking} isStreaming={isStreaming} />
          )}

          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {message.attachments.map((attachment) => (
                <AttachmentChip key={attachment.id} attachment={attachment} />
              ))}
            </div>
          )}

          {/* Main content */}
          <div className="text-white/90 text-sm leading-relaxed prose prose-invert prose-sm max-w-none">
            <ReactMarkdown
              components={{
                code: ({ className, children, ...props }) => {
                  const match = /language-(\w+)/.exec(className || '');
                  const isInline = !match;

                  if (isInline) {
                    return (
                      <code
                        className="px-1.5 py-0.5 rounded bg-white/10 text-blue-300 font-mono text-xs"
                        {...props}
                      >
                        {children}
                      </code>
                    );
                  }

                  return (
                    <CodeBlock
                      code={String(children).replace(/\n$/, '')}
                      language={match[1]}
                    />
                  );
                },
                p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                ul: ({ children }) => (
                  <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>
                ),
                a: ({ href, children }) => (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 hover:text-blue-300 underline"
                  >
                    {children}
                  </a>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>

          {/* Tool calls */}
          {message.toolCalls?.map((tool) => (
            <ToolCallBlock key={tool.id} tool={tool} />
          ))}

          {/* Streaming cursor */}
          {isStreaming && (
            <motion.span
              className="inline-block w-2 h-4 bg-blue-400 ml-1 rounded-sm"
              animate={{ opacity: [1, 0] }}
              transition={{ duration: 0.8, repeat: Infinity }}
            />
          )}
        </GlassPanel>

        {/* Metadata */}
        {!isUser && message.model_name && (
          <div className="flex items-center gap-3 mt-1.5 px-1 text-[10px] text-white/30">
            <span>{message.model_name}</span>
            {message.tokens_out && <span>{message.tokens_out} tokens</span>}
            {message.cost_usd && <span>${message.cost_usd.toFixed(4)}</span>}
          </div>
        )}
      </div>

      {/* Avatar placeholder for user to maintain layout */}
      {isUser && <div className="w-8 h-8 flex-shrink-0" />}
    </motion.div>
  );
}
