'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Columns, AlignJustify, FileCode } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassPanel, GlassButton, GlassTooltip } from '@/components/ui';
import { DiffView } from './DiffView';
import { DiffActions } from './DiffActions';
import type { FileChange } from '@carbon/shared/types';

export interface DiffTheaterProps {
  isOpen: boolean;
  onClose: () => void;
  files: FileChange[];
  onAccept: (index: number) => void;
  onReject: (index: number) => void;
  onEdit: (index: number) => void;
  onAcceptAll: () => void;
}

export function DiffTheater({
  isOpen,
  onClose,
  files,
  onAccept,
  onReject,
  onEdit,
  onAcceptAll,
}: DiffTheaterProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'unified' | 'split'>('split');

  const currentFile = files[currentIndex];

  if (!isOpen || !currentFile) return null;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center p-8"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      >
        {/* Backdrop */}
        <motion.div
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Theater container */}
        <motion.div
          className="relative w-full max-w-6xl h-[85vh] flex flex-col"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          <GlassPanel
            className="flex-1 flex flex-col overflow-hidden"
            animate={false}
            hover={false}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06]">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-white/90">
                  Diff Theater
                </h2>
                <div className="flex items-center gap-2 px-3 py-1 bg-white/[0.05] rounded-lg">
                  <FileCode className="w-4 h-4 text-white/50" />
                  <span className="text-sm font-mono text-white/70">
                    {currentFile.path}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* View mode toggle */}
                <div className="flex items-center bg-white/[0.05] rounded-lg p-0.5">
                  <GlassTooltip content="Unified view" side="bottom">
                    <button
                      onClick={() => setViewMode('unified')}
                      className={cn(
                        'p-1.5 rounded-md transition-colors',
                        viewMode === 'unified'
                          ? 'bg-indigo-500/20 text-indigo-400'
                          : 'text-white/50 hover:text-white/70'
                      )}
                    >
                      <AlignJustify className="w-4 h-4" />
                    </button>
                  </GlassTooltip>
                  <GlassTooltip content="Split view" side="bottom">
                    <button
                      onClick={() => setViewMode('split')}
                      className={cn(
                        'p-1.5 rounded-md transition-colors',
                        viewMode === 'split'
                          ? 'bg-indigo-500/20 text-indigo-400'
                          : 'text-white/50 hover:text-white/70'
                      )}
                    >
                      <Columns className="w-4 h-4" />
                    </button>
                  </GlassTooltip>
                </div>

                {/* Close button */}
                <GlassButton
                  variant="ghost"
                  size="icon"
                  onClick={onClose}
                  className="h-8 w-8"
                >
                  <X className="w-4 h-4" />
                </GlassButton>
              </div>
            </div>

            {/* Diff content */}
            <div className="flex-1 overflow-auto bg-black/20">
              {currentFile.diff ? (
                <DiffView diff={currentFile.diff} mode={viewMode} />
              ) : (
                <div className="flex items-center justify-center h-full text-white/40">
                  <p>No diff available for this file</p>
                </div>
              )}
            </div>

            {/* Actions */}
            <DiffActions
              currentIndex={currentIndex}
              totalFiles={files.length}
              onAccept={() => onAccept(currentIndex)}
              onReject={() => onReject(currentIndex)}
              onEdit={() => onEdit(currentIndex)}
              onAcceptAll={onAcceptAll}
              onPrevious={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              onNext={() => setCurrentIndex((i) => Math.min(files.length - 1, i + 1))}
            />
          </GlassPanel>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
