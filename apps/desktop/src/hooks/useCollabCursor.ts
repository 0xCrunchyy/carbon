'use client';

import { useEffect, useCallback, useRef } from 'react';
import { useCollabStore } from '@/stores/collabStore';
import type { CursorPosition } from '@carbon/shared/types';

export function useCollabCursor() {
  const { currentSession, updateCursor } = useCollabStore();
  const throttleRef = useRef<NodeJS.Timeout | null>(null);

  const handleMouseMove = useCallback(
    (event: MouseEvent) => {
      if (!currentSession) return;

      // Throttle cursor updates to 60fps max
      if (throttleRef.current) return;

      throttleRef.current = setTimeout(() => {
        throttleRef.current = null;
      }, 16); // ~60fps

      const cursor: CursorPosition = {
        x: event.clientX,
        y: event.clientY,
        element: (event.target as HTMLElement)?.id || undefined,
      };

      updateCursor(cursor);
    },
    [currentSession, updateCursor]
  );

  const handleMouseLeave = useCallback(() => {
    if (!currentSession) return;
    updateCursor(null);
  }, [currentSession, updateCursor]);

  useEffect(() => {
    if (!currentSession) return;

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);

      if (throttleRef.current) {
        clearTimeout(throttleRef.current);
      }
    };
  }, [currentSession, handleMouseMove, handleMouseLeave]);
}
