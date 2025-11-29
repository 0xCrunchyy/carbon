'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Link2,
  Copy,
  Check,
  Crown,
  Gamepad2,
  Eye,
  X,
  Plus,
  LogIn,
  Loader2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { GlassPanel, GlassButton, GlassInput, GlassBadge, GlassModal } from '@/components/ui';
import { ParticipantList } from './ParticipantList';
import { useCollabStore } from '@/stores/collabStore';

export interface SessionPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SessionPanel({ isOpen, onClose }: SessionPanelProps) {
  const {
    currentSession,
    participants,
    myRole,
    isHost,
    isConnecting,
    isConnected,
    connectionError,
    createSession,
    joinSession,
    leaveSession,
    passDriver,
  } = useCollabStore();

  const [sessionName, setSessionName] = useState('');
  const [joinSessionId, setJoinSessionId] = useState('');
  const [copied, setCopied] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  const handleCreateSession = () => {
    if (sessionName.trim()) {
      createSession(sessionName.trim());
      setShowCreateModal(false);
      setSessionName('');
    }
  };

  const handleJoinSession = async () => {
    if (joinSessionId.trim()) {
      // Extract session ID from various formats
      let sessionId = joinSessionId.trim();

      // Handle carbon:// URLs
      if (sessionId.startsWith('carbon://session/')) {
        sessionId = sessionId.replace('carbon://session/', '');
      }

      await joinSession(sessionId);
      setShowJoinModal(false);
      setJoinSessionId('');
    }
  };

  const handleCopyLink = async () => {
    if (currentSession) {
      const link = `carbon://session/${currentSession.id}`;
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 20 }}
        className="w-72"
      >
        <GlassPanel className="h-full flex flex-col" hover={false}>
          {/* Header */}
          <div className="p-4 border-b border-gray-200 dark:border-white/[0.06]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                <span className="text-sm font-medium text-gray-900 dark:text-white/90">
                  Collaboration
                </span>
              </div>
              <GlassButton
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                onClick={onClose}
              >
                <X className="w-4 h-4" />
              </GlassButton>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {currentSession ? (
              <div className="space-y-4">
                {/* Session info */}
                <div>
                  <h3 className="text-sm font-medium text-gray-900 dark:text-white/90 mb-1">
                    {currentSession.name}
                  </h3>
                  <div className="flex items-center gap-2">
                    <GlassBadge variant="success" size="sm" dot>
                      {participants.filter((p) => p.isOnline).length} connected
                    </GlassBadge>
                    <GlassBadge variant="info" size="sm">
                      {currentSession.mode.toUpperCase()}
                    </GlassBadge>
                  </div>
                </div>

                {/* Invite link */}
                <div className="p-3 rounded-xl bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-gray-500 dark:text-white/50">Invite Link</span>
                    <GlassButton
                      variant="ghost"
                      size="sm"
                      onClick={handleCopyLink}
                      className="h-7"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </GlassButton>
                  </div>
                  <code className="text-xs text-gray-400 dark:text-white/40 font-mono break-all">
                    carbon://session/{currentSession.id}
                  </code>
                </div>

                {/* Participants */}
                <ParticipantList
                  participants={participants}
                  currentUserId={useCollabStore.getState().myId}
                  isHost={isHost}
                  onPassDriver={passDriver}
                />

                {/* Connection status */}
                <div className="p-3 rounded-xl bg-gray-100 dark:bg-black/20 border border-gray-200 dark:border-white/[0.06]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500 dark:text-white/50">Connection</span>
                    <div className="flex items-center gap-2">
                      {isConnected ? (
                        <>
                          <Wifi className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                          <span className="text-xs text-emerald-500 dark:text-emerald-400">Connected</span>
                        </>
                      ) : isConnecting ? (
                        <>
                          <Loader2 className="w-3 h-3 text-blue-500 dark:text-blue-400 animate-spin" />
                          <span className="text-xs text-blue-500 dark:text-blue-400">Connecting...</span>
                        </>
                      ) : (
                        <>
                          <WifiOff className="w-3 h-3 text-gray-400 dark:text-white/40" />
                          <span className="text-xs text-gray-400 dark:text-white/40">Disconnected</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Your role */}
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                  <div className="flex items-center gap-2">
                    {myRole === 'host' && <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
                    {myRole === 'driver' && <Gamepad2 className="w-4 h-4 text-blue-500 dark:text-blue-400" />}
                    {myRole === 'navigator' && <Eye className="w-4 h-4 text-gray-500 dark:text-white/50" />}
                    <span className="text-sm text-gray-900 dark:text-white/90 capitalize">{myRole}</span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-white/50 mt-1">
                    {myRole === 'host' && 'You can manage the session and assign roles.'}
                    {myRole === 'driver' && 'You can send messages and approve tools.'}
                    {myRole === 'navigator' && 'You can view and suggest, but not control.'}
                  </p>
                </div>

                {/* Leave session */}
                <GlassButton
                  variant="danger"
                  className="w-full"
                  onClick={leaveSession}
                >
                  Leave Session
                </GlassButton>
              </div>
            ) : (
              <div className="text-center py-8">
                {isConnecting ? (
                  <>
                    <Loader2 className="w-12 h-12 mx-auto text-blue-500 dark:text-blue-400 mb-4 animate-spin" />
                    <h3 className="text-sm font-medium text-gray-700 dark:text-white/80 mb-2">
                      Connecting...
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-white/50">
                      Establishing P2P connection
                    </p>
                  </>
                ) : connectionError ? (
                  <>
                    <WifiOff className="w-12 h-12 mx-auto text-red-500 dark:text-red-400 mb-4" />
                    <h3 className="text-sm font-medium text-gray-700 dark:text-white/80 mb-2">
                      Connection Failed
                    </h3>
                    <p className="text-xs text-red-500/80 dark:text-red-400/80 mb-4">
                      {connectionError}
                    </p>
                    <GlassButton
                      variant="ghost"
                      onClick={() => useCollabStore.getState().setConnectionError(null)}
                    >
                      Try Again
                    </GlassButton>
                  </>
                ) : (
                  <>
                    <Users className="w-12 h-12 mx-auto text-gray-300 dark:text-white/20 mb-4" />
                    <h3 className="text-sm font-medium text-gray-700 dark:text-white/80 mb-2">
                      No Active Session
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-white/50 mb-6">
                      Create a session to collaborate with others in real-time.
                    </p>
                    <div className="flex flex-col gap-2">
                      <GlassButton
                        variant="primary"
                        onClick={() => setShowCreateModal(true)}
                        className="w-full"
                        glow
                      >
                        <Plus className="w-4 h-4" />
                        Create Session
                      </GlassButton>
                      <GlassButton
                        variant="ghost"
                        onClick={() => setShowJoinModal(true)}
                        className="w-full"
                      >
                        <LogIn className="w-4 h-4" />
                        Join Session
                      </GlassButton>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </GlassPanel>
      </motion.div>

      {/* Create session modal */}
      <GlassModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Collaboration Session"
      >
        <div className="space-y-4">
          <GlassInput
            label="Session Name"
            value={sessionName}
            onChange={(e) => setSessionName(e.target.value)}
            placeholder="e.g., API Implementation"
          />

          <div className="flex items-center justify-end gap-3 pt-2">
            <GlassButton variant="ghost" onClick={() => setShowCreateModal(false)}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="primary"
              onClick={handleCreateSession}
              disabled={!sessionName.trim()}
              glow
            >
              Create
            </GlassButton>
          </div>
        </div>
      </GlassModal>

      {/* Join session modal */}
      <GlassModal
        isOpen={showJoinModal}
        onClose={() => setShowJoinModal(false)}
        title="Join Collaboration Session"
      >
        <div className="space-y-4">
          <GlassInput
            label="Session Link or ID"
            value={joinSessionId}
            onChange={(e) => setJoinSessionId(e.target.value)}
            placeholder="carbon://session/abc123 or abc123"
          />

          <p className="text-xs text-gray-400 dark:text-white/40">
            Paste the session link shared by the host, or enter the session ID directly.
          </p>

          <div className="flex items-center justify-end gap-3 pt-2">
            <GlassButton variant="ghost" onClick={() => setShowJoinModal(false)}>
              Cancel
            </GlassButton>
            <GlassButton
              variant="primary"
              onClick={handleJoinSession}
              disabled={!joinSessionId.trim()}
              glow
            >
              <LogIn className="w-4 h-4" />
              Join
            </GlassButton>
          </div>
        </div>
      </GlassModal>
    </AnimatePresence>
  );
}
