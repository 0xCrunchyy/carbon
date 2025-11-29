'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { Participant } from '@carbon/shared/types';

export interface PresenceCursorsProps {
  participants: Participant[];
  currentUserId: string;
}

// Predefined colors for cursors
const cursorColors = [
  '#3b82f6', // blue
  '#0ea5e9', // sky
  '#06b6d4', // cyan
  '#10b981', // emerald
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // purple
  '#84cc16', // lime
];

function getCursorColor(index: number): string {
  return cursorColors[index % cursorColors.length];
}

export function PresenceCursors({ participants, currentUserId }: PresenceCursorsProps) {
  const otherParticipants = participants.filter(
    (p) => p.id !== currentUserId && p.isOnline && p.cursor
  );

  return (
    <div className="fixed inset-0 pointer-events-none z-50">
      <AnimatePresence>
        {otherParticipants.map((participant, index) => {
          if (!participant.cursor) return null;

          const color = getCursorColor(index);

          return (
            <motion.div
              key={participant.id}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              style={{
                left: participant.cursor.x,
                top: participant.cursor.y,
              }}
              className="absolute"
            >
              {/* Cursor */}
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                className="drop-shadow-lg"
              >
                <path
                  d="M5.5 3.21a1 1 0 0 1 1.13.21l11 11a1 1 0 0 1-.21 1.6l-4.83 2.42a1 1 0 0 0-.5.64l-1.5 5.38a1 1 0 0 1-1.9.05L5.1 4.4a1 1 0 0 1 .4-1.19z"
                  fill={color}
                  stroke="white"
                  strokeWidth="1.5"
                />
              </svg>

              {/* Name label */}
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute left-5 top-5"
              >
                <div
                  className="px-2 py-0.5 rounded text-xs font-medium text-white whitespace-nowrap"
                  style={{ backgroundColor: color }}
                >
                  {participant.name}
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
