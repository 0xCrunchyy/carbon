'use client';

import { useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles, Code, Search, Bug, FileCode } from 'lucide-react';
import { MessageBlock } from './MessageBlock';
import { useOnboardingStore } from '@/stores/onboardingStore';
import type { Message } from '@carbon/shared/types';

export interface MessageListProps {
  messages: Message[];
  isStreaming?: boolean;
  streamingMessageId?: string;
  onSuggestionClick?: (suggestion: string) => void;
}

export function MessageList({
  messages,
  isStreaming = false,
  streamingMessageId,
  onSuggestionClick,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const { userName } = useOnboardingStore();

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const suggestions = [
    { text: 'Explain this codebase', icon: Code },
    { text: 'Find all TODO comments', icon: Search },
    { text: 'Debug this issue', icon: Bug },
    { text: 'Write tests for...', icon: FileCode },
  ];

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden">
        {/* Animated background gradients */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(59,130,246,0.08),transparent_70%)]" />
          <motion.div
            className="absolute top-1/4 left-1/4 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl"
            animate={{
              x: [0, 30, 0],
              y: [0, -20, 0],
              scale: [1, 1.1, 1],
            }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute bottom-1/4 right-1/4 w-48 h-48 bg-sky-500/10 rounded-full blur-3xl"
            animate={{
              x: [0, -20, 0],
              y: [0, 30, 0],
              scale: [1, 1.2, 1],
            }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          />
        </div>

        {/* Floating particles */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {[...Array(12)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-1 h-1 bg-blue-400/40 rounded-full"
              style={{
                left: `${10 + (i * 7) % 80}%`,
                top: `${20 + (i * 11) % 60}%`,
              }}
              animate={{
                y: [0, -30, 0],
                opacity: [0.2, 0.6, 0.2],
              }}
              transition={{
                duration: 3 + (i % 3),
                repeat: Infinity,
                delay: i * 0.3,
                ease: 'easeInOut',
              }}
            />
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center max-w-lg relative z-10"
        >
          {/* Animated logo */}
          <motion.div
            className="relative mb-1 inline-flex"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 200, damping: 15 }}
          >
            <img src="/icon-white.png" alt="Carbon" className="w-32 h-32" />
          </motion.div>

          {/* Title */}
          <motion.h2
            className="text-2xl font-bold mb-3 bg-gradient-to-r from-white via-blue-100 to-white bg-clip-text text-transparent"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            {userName ? `Welcome back, ${userName}` : 'Welcome to Carbon'}
          </motion.h2>

          <motion.p
            className="text-sm text-white/50 mb-8 max-w-sm mx-auto"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            Your intelligent coding assistant. Ask me to help with code, debug issues, or explore your codebase.
          </motion.p>

          {/* Suggestion buttons */}
          <motion.div
            className="flex flex-wrap justify-center gap-2"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            {suggestions.map((suggestion, index) => (
              <motion.button
                key={suggestion.text}
                onClick={() => onSuggestionClick?.(suggestion.text)}
                className="group flex items-center gap-2 px-4 py-2.5 text-sm text-white/70 bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:border-blue-500/30 rounded-xl transition-all duration-200 hover:shadow-[0_0_20px_rgba(59,130,246,0.15)]"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + index * 0.05 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <suggestion.icon className="w-4 h-4 text-blue-400/70 group-hover:text-blue-400 transition-colors" />
                {suggestion.text}
              </motion.button>
            ))}
          </motion.div>
        </motion.div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex-1 overflow-y-auto">
      <div className="py-4">
        <AnimatePresence mode="popLayout">
          {messages.map((message) => (
            <MessageBlock
              key={message.id}
              message={message}
              isStreaming={isStreaming && message.id === streamingMessageId}
            />
          ))}
        </AnimatePresence>

        {/* Typing indicator when waiting for response */}
        {isStreaming && !streamingMessageId && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex gap-4 px-6 py-4"
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/25">
              <span className="text-xs font-bold text-white">C</span>
            </div>
            <div className="flex items-center gap-1 px-4 py-3">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="w-2 h-2 rounded-full bg-blue-400"
                  animate={{ y: [0, -6, 0] }}
                  transition={{
                    duration: 0.6,
                    repeat: Infinity,
                    delay: i * 0.15,
                  }}
                />
              ))}
            </div>
          </motion.div>
        )}
      </div>
      <div ref={bottomRef} />
    </div>
  );
}
