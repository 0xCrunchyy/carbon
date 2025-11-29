'use client';

import { cn } from '@/lib/utils';
import { DiffLine } from './DiffLine';
import type { FileDiff, DiffHunk } from '@carbon/shared/types';

export interface DiffViewProps {
  diff: FileDiff;
  mode?: 'unified' | 'split';
  showLineNumbers?: boolean;
}

export function DiffView({
  diff,
  mode = 'unified',
  showLineNumbers = true,
}: DiffViewProps) {
  if (mode === 'split') {
    return <SplitDiffView diff={diff} showLineNumbers={showLineNumbers} />;
  }

  return (
    <div className="overflow-auto">
      {diff.hunks.map((hunk, hunkIndex) => (
        <div key={hunkIndex} className="mb-4 last:mb-0">
          {/* Hunk header */}
          <div className="px-4 py-1 bg-indigo-500/10 text-indigo-400 text-xs font-mono border-b border-white/[0.06]">
            @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},{hunk.newLines} @@
          </div>

          {/* Hunk lines */}
          <div className="py-1">
            {hunk.lines.map((line, lineIndex) => (
              <DiffLine
                key={lineIndex}
                line={line}
                showLineNumbers={showLineNumbers}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SplitDiffView({
  diff,
  showLineNumbers,
}: {
  diff: FileDiff;
  showLineNumbers: boolean;
}) {
  return (
    <div className="flex overflow-auto">
      {/* Left side (old) */}
      <div className="flex-1 border-r border-white/[0.06]">
        <div className="px-3 py-1.5 bg-red-500/5 text-red-400 text-xs font-medium border-b border-white/[0.06]">
          Before ({diff.deletions} deletions)
        </div>
        <div className="py-1">
          {diff.hunks.map((hunk, hunkIndex) => (
            <div key={hunkIndex} className="mb-2">
              {hunk.lines
                .filter((line) => line.type !== 'add')
                .map((line, lineIndex) => (
                  <div
                    key={lineIndex}
                    className={cn(
                      'flex font-mono text-xs px-3 py-0.5',
                      line.type === 'remove' && 'bg-red-500/10 text-red-300',
                      line.type === 'context' && 'text-white/50'
                    )}
                  >
                    {showLineNumbers && (
                      <span className="w-10 text-right pr-3 text-white/20 select-none">
                        {line.oldLineNumber}
                      </span>
                    )}
                    <span className="flex-1 whitespace-pre-wrap">{line.content}</span>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </div>

      {/* Right side (new) */}
      <div className="flex-1">
        <div className="px-3 py-1.5 bg-emerald-500/5 text-emerald-400 text-xs font-medium border-b border-white/[0.06]">
          After ({diff.additions} additions)
        </div>
        <div className="py-1">
          {diff.hunks.map((hunk, hunkIndex) => (
            <div key={hunkIndex} className="mb-2">
              {hunk.lines
                .filter((line) => line.type !== 'remove')
                .map((line, lineIndex) => (
                  <div
                    key={lineIndex}
                    className={cn(
                      'flex font-mono text-xs px-3 py-0.5',
                      line.type === 'add' && 'bg-emerald-500/10 text-emerald-300',
                      line.type === 'context' && 'text-white/50'
                    )}
                  >
                    {showLineNumbers && (
                      <span className="w-10 text-right pr-3 text-white/20 select-none">
                        {line.newLineNumber}
                      </span>
                    )}
                    <span className="flex-1 whitespace-pre-wrap">{line.content}</span>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
