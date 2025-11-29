'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Plus, Terminal as TerminalIcon, Sparkles, ChevronDown } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import { cn } from '@/lib/utils';
import { KNOWN_FRAMEWORKS, FrameworkId } from '@carbon/shared/types';

interface FrameworkPtyOutput {
  id: string;
  data: string;
}

interface FrameworkPtyExit {
  id: string;
  framework: string;
  exit_status?: boolean;
  error?: string;
}

export interface AgentSession {
  id: string;
  framework: FrameworkId;
  projectPath?: string;
  createdAt: Date;
  hasExited: boolean;
  exitStatus?: boolean;
  error?: string;
}

interface CodingAgentPanelProps {
  sessions: AgentSession[];
  activeSessionId: string | null;
  onSessionSelect: (id: string) => void;
  onSessionClose: (id: string) => void;
  onNewSession: (framework: FrameworkId) => void;
  onClose: () => void;
  projectPath?: string;
  detectedFrameworks: FrameworkId[];
}

// Dynamic import xterm
let Terminal: typeof import('xterm').Terminal | null = null;
let FitAddon: typeof import('xterm-addon-fit').FitAddon | null = null;

// Individual terminal component
function AgentTerminal({
  session,
  isActive,
  onExited,
}: {
  session: AgentSession;
  isActive: boolean;
  onExited: (exitStatus?: boolean, error?: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<InstanceType<typeof import('xterm').Terminal> | null>(null);
  const fitAddonRef = useRef<InstanceType<typeof import('xterm-addon-fit').FitAddon> | null>(null);
  const unlistenOutputRef = useRef<UnlistenFn | null>(null);
  const unlistenExitRef = useRef<UnlistenFn | null>(null);
  const ptyStartedRef = useRef(false);
  const initializedRef = useRef(false);
  const onExitedRef = useRef(onExited);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep onExited ref updated
  useEffect(() => {
    onExitedRef.current = onExited;
  }, [onExited]);

  // Load xterm dynamically
  useEffect(() => {
    const loadXterm = async () => {
      if (typeof window === 'undefined') return;
      try {
        const xtermModule = await import('xterm');
        const fitModule = await import('xterm-addon-fit');
        Terminal = xtermModule.Terminal;
        FitAddon = fitModule.FitAddon;
        setIsReady(true);
      } catch (e) {
        console.error('[AgentTerminal] Failed to load xterm:', e);
        setError('Failed to load terminal library');
      }
    };
    loadXterm();
  }, []);

  // Initialize terminal - only once per session
  useEffect(() => {
    if (!isReady || !containerRef.current || !Terminal || !FitAddon) return;
    if (initializedRef.current) return;

    initializedRef.current = true;

    const terminal = new Terminal({
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, monospace",
      theme: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#58a6ff',
        cursorAccent: '#0d1117',
        selectionBackground: '#264f78',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc',
      },
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 10000,
      convertEol: true,
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);
    terminal.open(containerRef.current);
    terminalRef.current = terminal;
    fitAddonRef.current = fitAddon;

    // Fit and start PTY
    requestAnimationFrame(async () => {
      if (ptyStartedRef.current) return;

      try {
        fitAddon.fit();
        const cols = terminal.cols || 80;
        const rows = terminal.rows || 24;

        await invoke('start_framework_pty', {
          id: session.id,
          framework: session.framework,
          projectPath: session.projectPath || null,
          initialPrompt: null,
          cols,
          rows,
        });

        ptyStartedRef.current = true;
      } catch (e) {
        console.error('[AgentTerminal] Failed to start PTY:', e);
        setError(String(e));
      }
    });

    // Handle input
    const dataDisposable = terminal.onData((data) => {
      invoke('write_framework_pty', { id: session.id, data }).catch(console.error);
    });

    // Listen for output
    const setupListeners = async () => {
      unlistenOutputRef.current = await listen<FrameworkPtyOutput>(
        'framework-pty-output',
        (event) => {
          if (event.payload.id === session.id && terminalRef.current) {
            terminalRef.current.write(event.payload.data);
          }
        }
      );

      unlistenExitRef.current = await listen<FrameworkPtyExit>(
        'framework-pty-exit',
        (event) => {
          if (event.payload.id === session.id) {
            onExitedRef.current(event.payload.exit_status, event.payload.error);
          }
        }
      );
    };
    setupListeners();

    return () => {
      dataDisposable.dispose();
      unlistenOutputRef.current?.();
      unlistenExitRef.current?.();
      terminal.dispose();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, session.id]);

  // Handle resize
  useEffect(() => {
    if (!isReady || !isActive) return;

    const handleResize = () => {
      if (fitAddonRef.current && terminalRef.current) {
        try {
          fitAddonRef.current.fit();
          const cols = terminalRef.current.cols;
          const rows = terminalRef.current.rows;
          if (cols && rows && ptyStartedRef.current) {
            invoke('resize_framework_pty', { id: session.id, cols, rows }).catch(console.error);
          }
        } catch (e) {
          // Ignore
        }
      }
    };

    requestAnimationFrame(handleResize);

    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(handleResize);
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
    };
  }, [isReady, isActive, session.id]);

  // Focus when active
  useEffect(() => {
    if (isActive && terminalRef.current) {
      terminalRef.current.focus();
    }
  }, [isActive]);

  if (error) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 max-w-md">
          <div className="flex items-center gap-2 text-red-400 mb-2">
            <TerminalIcon className="w-4 h-4" />
            <span className="font-medium">Failed to start</span>
          </div>
          <p className="text-sm text-red-300/70">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="flex-1 absolute inset-0"
      style={{
        visibility: isActive ? 'visible' : 'hidden',
        zIndex: isActive ? 1 : 0,
      }}
      onClick={() => terminalRef.current?.focus()}
    />
  );
}

export function CodingAgentPanel({
  sessions,
  activeSessionId,
  onSessionSelect,
  onSessionClose,
  onNewSession,
  onClose,
  projectPath,
  detectedFrameworks,
}: CodingAgentPanelProps) {
  const [showNewMenu, setShowNewMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowNewMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCloseSession = useCallback(async (sessionId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await invoke('close_framework_pty', { id: sessionId });
    } catch (err) {
      console.error('Failed to close PTY:', err);
    }
    onSessionClose(sessionId);
  }, [onSessionClose]);

  const handleSessionExited = useCallback((sessionId: string, exitStatus?: boolean, error?: string) => {
    // Session exited - could update UI state here
    console.log('[CodingAgentPanel] Session exited:', sessionId, exitStatus, error);
  }, []);

  const activeSession = sessions.find((s) => s.id === activeSessionId) || sessions[0];

  return (
    <div className="flex flex-col h-full">
      {/* Header with tabs */}
      <div className="flex-shrink-0 flex items-center gap-1 px-2 py-1.5 bg-[#161b22] border-b border-white/[0.06]">
        {/* Tabs */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto">
          {sessions.map((session) => {
            const isActive = session.id === activeSession?.id;
            const info = KNOWN_FRAMEWORKS[session.framework];
            return (
              <button
                key={session.id}
                onClick={() => onSessionSelect(session.id)}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 rounded-md text-sm whitespace-nowrap',
                  'transition-colors group',
                  isActive
                    ? 'bg-[#0d1117] text-white'
                    : 'text-white/50 hover:text-white/70 hover:bg-white/5'
                )}
              >
                {session.framework === 'claude-code' ? (
                  <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                ) : (
                  <TerminalIcon className="w-3.5 h-3.5 text-blue-400" />
                )}
                <span>{info?.displayName || session.framework}</span>
                {session.hasExited && (
                  <span className={cn(
                    'px-1 py-0.5 rounded text-[10px]',
                    session.error ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'
                  )}>
                    {session.error ? 'Error' : 'Done'}
                  </span>
                )}
                <button
                  onClick={(e) => handleCloseSession(session.id, e)}
                  className="ml-1 p-0.5 rounded hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <X className="w-3 h-3" />
                </button>
              </button>
            );
          })}
        </div>

        {/* New session button */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowNewMenu(!showNewMenu)}
            className="p-1.5 text-white/50 hover:text-white/90 hover:bg-white/10 rounded transition-colors"
            title="New agent"
          >
            <Plus className="w-4 h-4" />
          </button>

          <AnimatePresence>
            {showNewMenu && (
              <motion.div
                initial={{ opacity: 0, y: -5, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -5, scale: 0.95 }}
                className="absolute right-0 top-full mt-1 z-50 min-w-[180px] py-1 rounded-lg bg-gray-900 border border-white/10 shadow-xl"
              >
                {detectedFrameworks.map((fw) => {
                  const info = KNOWN_FRAMEWORKS[fw];
                  return (
                    <button
                      key={fw}
                      onClick={() => {
                        onNewSession(fw);
                        setShowNewMenu(false);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5"
                    >
                      {fw === 'claude-code' ? (
                        <Sparkles className="w-4 h-4 text-orange-400" />
                      ) : (
                        <TerminalIcon className="w-4 h-4 text-blue-400" />
                      )}
                      {info?.displayName || fw}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Close panel button */}
        <button
          onClick={onClose}
          className="p-1.5 text-white/50 hover:text-white/90 hover:bg-white/10 rounded transition-colors"
          title="Close panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Terminal area */}
      <div className="flex-1 relative overflow-hidden">
        {sessions.length === 0 ? (
          <div className="flex-1 flex items-center justify-center h-full text-white/40">
            <div className="text-center">
              <TerminalIcon className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p className="text-sm">No active sessions</p>
              <p className="text-xs mt-1">Click + to start a coding agent</p>
            </div>
          </div>
        ) : (
          sessions.map((session) => (
            <AgentTerminal
              key={session.id}
              session={session}
              isActive={session.id === activeSession?.id}
              onExited={(exitStatus, error) => handleSessionExited(session.id, exitStatus, error)}
            />
          ))
        )}
      </div>
    </div>
  );
}
