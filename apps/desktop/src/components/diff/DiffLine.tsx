'use client';

import { cn } from '@/lib/utils';
import type { DiffLine as DiffLineType } from '@carbon/shared/types';

export interface DiffLineProps {
  line: DiffLineType;
  showLineNumbers?: boolean;
}

export function DiffLine({ line, showLineNumbers = true }: DiffLineProps) {
  const typeStyles = {
    add: 'bg-emerald-500/10 text-emerald-300',
    remove: 'bg-red-500/10 text-red-300',
    context: 'text-white/60',
  };

  const prefixes = {
    add: '+',
    remove: '-',
    context: ' ',
  };

  const lineNumStyles = {
    add: 'text-emerald-500/40',
    remove: 'text-red-500/40',
    context: 'text-white/20',
  };

  return (
    <div className={cn('flex font-mono text-xs', typeStyles[line.type])}>
      {showLineNumbers && (
        <>
          <span className={cn('w-12 pr-2 text-right select-none flex-shrink-0', lineNumStyles[line.type])}>
            {line.oldLineNumber || ''}
          </span>
          <span className={cn('w-12 pr-2 text-right select-none flex-shrink-0', lineNumStyles[line.type])}>
            {line.newLineNumber || ''}
          </span>
        </>
      )}
      <span className="w-4 text-center select-none flex-shrink-0 opacity-50">
        {prefixes[line.type]}
      </span>
      <span className="flex-1 whitespace-pre-wrap break-all pr-4">
        {line.content || ' '}
      </span>
    </div>
  );
}
