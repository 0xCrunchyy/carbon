'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Crown, Gamepad2, Eye, MoreHorizontal, UserMinus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassButton, GlassDropdown, GlassBadge } from '@/components/ui';
import type { Participant, SessionRole } from '@carbon/shared/types';

const roleIcons: Record<SessionRole, typeof Crown> = {
  host: Crown,
  driver: Gamepad2,
  navigator: Eye,
};

const roleColors: Record<SessionRole, string> = {
  host: 'text-amber-500 dark:text-amber-400',
  driver: 'text-indigo-500 dark:text-indigo-400',
  navigator: 'text-gray-500 dark:text-white/50',
};

export interface ParticipantListProps {
  participants: Participant[];
  currentUserId: string;
  isHost: boolean;
  onPassDriver: (toParticipantId: string) => void;
  onRemoveParticipant?: (participantId: string) => void;
}

export function ParticipantList({
  participants,
  currentUserId,
  isHost,
  onPassDriver,
  onRemoveParticipant,
}: ParticipantListProps) {
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-medium text-gray-500 dark:text-white/50 uppercase tracking-wider">
        Participants ({participants.length})
      </h4>

      <div className="space-y-1">
        <AnimatePresence>
          {participants.map((participant) => {
            const Icon = roleIcons[participant.role];
            const isMe = participant.id === currentUserId;

            return (
              <motion.div
                key={participant.id}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className={cn(
                  'flex items-center gap-3 p-2 rounded-lg',
                  'transition-colors',
                  isMe && 'bg-gray-100 dark:bg-white/[0.03]'
                )}
              >
                {/* Avatar */}
                <div className="relative">
                  <div
                    className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium',
                      'bg-gradient-to-br from-indigo-500/50 to-purple-500/50',
                      'text-white'
                    )}
                  >
                    {participant.name.slice(0, 2).toUpperCase()}
                  </div>
                  {/* Online indicator */}
                  <div
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-900',
                      participant.isOnline ? 'bg-emerald-400' : 'bg-gray-300 dark:bg-white/20'
                    )}
                  />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'text-sm font-medium truncate',
                        participant.isOnline ? 'text-gray-900 dark:text-white/90' : 'text-gray-500 dark:text-white/50'
                      )}
                    >
                      {participant.name}
                      {isMe && (
                        <span className="text-gray-400 dark:text-white/40 ml-1">(you)</span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Icon className={cn('w-3 h-3', roleColors[participant.role])} />
                    <span
                      className={cn(
                        'text-[10px] capitalize',
                        roleColors[participant.role]
                      )}
                    >
                      {participant.role}
                    </span>
                    {participant.isTyping && (
                      <span className="text-[10px] text-indigo-400 ml-2">
                        typing...
                      </span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                {isHost && !isMe && participant.role !== 'host' && (
                  <GlassDropdown
                    options={[
                      {
                        value: 'make-driver',
                        label: 'Make Driver',
                        description: 'Give control to this user',
                      },
                      {
                        value: 'make-navigator',
                        label: 'Make Navigator',
                        description: 'View-only access',
                      },
                      {
                        value: 'remove',
                        label: 'Remove',
                        description: 'Remove from session',
                      },
                    ]}
                    value=""
                    onChange={(action) => {
                      if (action === 'make-driver') {
                        onPassDriver(participant.id);
                      } else if (action === 'remove') {
                        onRemoveParticipant?.(participant.id);
                      }
                    }}
                    placeholder=""
                    className="w-8"
                  />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
