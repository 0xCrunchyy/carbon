'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { cn } from '@/lib/utils';

interface SplitViewProps {
  left: React.ReactNode;
  right: React.ReactNode | null;
  defaultRightWidth?: number;
  minLeftWidth?: number;
  minRightWidth?: number;
  onRightClose?: () => void;
}

export function SplitView({
  left,
  right,
  defaultRightWidth = 500,
  minLeftWidth = 400,
  minRightWidth = 350,
}: SplitViewProps) {
  const [rightWidth, setRightWidth] = useState(defaultRightWidth);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;

      const containerRect = containerRef.current.getBoundingClientRect();
      const containerWidth = containerRect.width;
      const mouseX = e.clientX - containerRect.left;

      // Calculate right panel width (from right edge)
      const newRightWidth = containerWidth - mouseX;

      // Clamp to min/max values
      const maxRightWidth = containerWidth - minLeftWidth;
      const clampedWidth = Math.max(minRightWidth, Math.min(maxRightWidth, newRightWidth));

      setRightWidth(clampedWidth);
    },
    [isDragging, minLeftWidth, minRightWidth]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  const showRight = right !== null;

  return (
    <div ref={containerRef} className="flex-1 flex overflow-hidden">
      {/* Left panel (Chat) */}
      <div
        className="flex flex-col overflow-hidden"
        style={{ width: showRight ? `calc(100% - ${rightWidth}px)` : '100%' }}
      >
        {left}
      </div>

      {/* Resize handle + Right panel */}
      {showRight && (
        <>
          {/* Resize handle */}
          <div
            className={cn(
              'w-1 flex-shrink-0 cursor-col-resize relative group',
              'bg-white/[0.06] hover:bg-blue-500/50 transition-colors',
              isDragging && 'bg-blue-500/50'
            )}
            onMouseDown={handleMouseDown}
          >
            {/* Wider hit area */}
            <div className="absolute inset-y-0 -left-1 -right-1" />
          </div>

          {/* Right panel (Coding Agents) */}
          <div
            className="flex flex-col overflow-hidden bg-[#0d1117]"
            style={{ width: rightWidth }}
          >
            {right}
          </div>
        </>
      )}
    </div>
  );
}
