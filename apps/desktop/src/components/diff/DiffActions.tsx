'use client';

import { Check, X, Edit3, ChevronLeft, ChevronRight } from 'lucide-react';
import { GlassButton, GlassDropdown } from '@/components/ui';
import { cn } from '@/lib/utils';

export interface DiffActionsProps {
  currentIndex: number;
  totalFiles: number;
  onAccept: () => void;
  onReject: () => void;
  onEdit: () => void;
  onAcceptAll: () => void;
  onPrevious: () => void;
  onNext: () => void;
  disabled?: boolean;
}

export function DiffActions({
  currentIndex,
  totalFiles,
  onAccept,
  onReject,
  onEdit,
  onAcceptAll,
  onPrevious,
  onNext,
  disabled = false,
}: DiffActionsProps) {
  const hasPrevious = currentIndex > 0;
  const hasNext = currentIndex < totalFiles - 1;

  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-white/[0.06] bg-black/20">
      {/* Navigation */}
      <div className="flex items-center gap-2">
        <GlassButton
          variant="ghost"
          size="sm"
          onClick={onPrevious}
          disabled={!hasPrevious || disabled}
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </GlassButton>

        <span className="text-sm text-white/50 px-2">
          File {currentIndex + 1} of {totalFiles}
        </span>

        <GlassButton
          variant="ghost"
          size="sm"
          onClick={onNext}
          disabled={!hasNext || disabled}
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </GlassButton>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <GlassButton
          variant="primary"
          size="sm"
          onClick={onAccept}
          disabled={disabled}
          glow
        >
          <Check className="w-4 h-4" />
          Accept
        </GlassButton>

        <GlassButton
          variant="danger"
          size="sm"
          onClick={onReject}
          disabled={disabled}
        >
          <X className="w-4 h-4" />
          Reject
        </GlassButton>

        <GlassButton
          variant="ghost"
          size="sm"
          onClick={onEdit}
          disabled={disabled}
        >
          <Edit3 className="w-4 h-4" />
          Edit
        </GlassButton>

        <div className="w-px h-6 bg-white/10 mx-1" />

        <GlassDropdown
          options={[
            { value: 'accept-all', label: 'Accept All', description: 'Apply all changes' },
            { value: 'reject-all', label: 'Reject All', description: 'Discard all changes' },
          ]}
          value=""
          onChange={(value) => {
            if (value === 'accept-all') onAcceptAll();
          }}
          placeholder="Bulk actions..."
          className="w-36"
        />
      </div>
    </div>
  );
}
