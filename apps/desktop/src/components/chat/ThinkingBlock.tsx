'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ThinkingBlockProps {
  content: string;
  isStreaming?: boolean;
  defaultExpanded?: boolean;
}

export function ThinkingBlock({
  content,
  isStreaming = false,
  defaultExpanded = false,
}: ThinkingBlockProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const lines = content.split('\n').filter(Boolean);
  const previewLines = lines.slice(0, 2);
  const hasMore = lines.length > 2;

  return (
    <motion.div
      className="mt-3 rounded-xl bg-purple-500/5 border border-purple-500/10 overflow-hidden"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-white/[0.02] transition-colors"
      >
        <Brain className="w-4 h-4 text-purple-400" />
        <span className="text-sm font-medium text-purple-400">Thinking</span>

        {isStreaming && (
          <motion.div
            className="flex gap-1 ml-2"
            animate={{ opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 1.5, repeat: Infinity }}
          >
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="w-1 h-1 rounded-full bg-purple-400"
                animate={{ y: [0, -3, 0] }}
                transition={{
                  duration: 0.6,
                  repeat: Infinity,
                  delay: i * 0.15,
                }}
              />
            ))}
          </motion.div>
        )}

        <div className="flex-1" />

        {hasMore && (
          <motion.div
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronDown className="w-4 h-4 text-purple-400/50" />
          </motion.div>
        )}
      </button>

      {/* Content */}
      <AnimatePresence initial={false}>
        {(expanded || !hasMore) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="px-4 pb-3 text-sm text-white/60 leading-relaxed border-t border-purple-500/10">
              <div className="pt-3 space-y-1">
                {lines.map((line, index) => (
                  <p key={index} className="whitespace-pre-wrap">
                    {line}
                  </p>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Preview when collapsed */}
      {!expanded && hasMore && (
        <div className="px-4 pb-3 text-sm text-white/40 leading-relaxed">
          {previewLines.map((line, index) => (
            <p key={index} className="truncate">
              {line}
            </p>
          ))}
          <p className="text-purple-400/60 text-xs mt-1">
            Click to expand ({lines.length - 2} more lines)
          </p>
        </div>
      )}
    </motion.div>
  );
}
