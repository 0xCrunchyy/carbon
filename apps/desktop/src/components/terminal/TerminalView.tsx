'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { Terminal as TerminalIcon, Plus, X } from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';
import { listen, UnlistenFn } from '@tauri-apps/api/event';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/stores/projectStore';
import { useTerminalStore } from '@/stores/terminalStore';

interface TerminalTab {
  id: string;
  name: string;
}

interface TerminalOutput {
  id: string;
  data: string;
}

// Dynamic import xterm to avoid SSR issues
let Terminal: typeof import('xterm').Terminal | null = null;
let FitAddon: typeof import('xterm-addon-fit').FitAddon | null = null;

export function TerminalView() {
  const { projects, activeProjectId } = useProjectStore();
  const activeProject = projects.find((p) => p.id === activeProjectId);
  const { consumePendingCommand, setActiveTerminalId } = useTerminalStore();

  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const terminalInstanceRef = useRef<InstanceType<typeof import('xterm').Terminal> | null>(null);
  const fitAddonInstanceRef = useRef<InstanceType<typeof import('xterm-addon-fit').FitAddon> | null>(null);
  const unlistenRef = useRef<UnlistenFn | null>(null);
  const dataListenerRef = useRef<{ dispose: () => void } | null>(null);
  const activeTerminalIdRef = useRef<string | null>(null);
  const isCreatingRef = useRef(false);
  const hasCreatedInitialRef = useRef(false);

  // Load xterm dynamically
  useEffect(() => {
    const loadXterm = async () => {
      if (typeof window === 'undefined') return;

      const xtermModule = await import('xterm');
      const fitModule = await import('xterm-addon-fit');

      Terminal = xtermModule.Terminal;
      FitAddon = fitModule.FitAddon;
      setIsReady(true);
    };

    loadXterm();
  }, []);

  // Cleanup function
  const cleanupTerminal = useCallback(() => {
    if (dataListenerRef.current) {
      dataListenerRef.current.dispose();
      dataListenerRef.current = null;
    }
    if (terminalInstanceRef.current) {
      terminalInstanceRef.current.dispose();
      terminalInstanceRef.current = null;
    }
    fitAddonInstanceRef.current = null;
  }, []);

  // Create a new terminal session
  const createTerminal = useCallback(async () => {
    if (!activeProject || !containerRef.current || !Terminal || !FitAddon || isCreatingRef.current) {
      return;
    }

    isCreatingRef.current = true;

    const terminalId = `terminal-${Date.now()}`;
    const terminalName = `Terminal ${tabs.length + 1}`;

    // Clean up existing terminal
    cleanupTerminal();

    // Clear the container
    if (containerRef.current) {
      containerRef.current.innerHTML = '';
    }

    // Create new xterm instance
    const terminal = new Terminal({
      fontSize: 13,
      fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, monospace",
      theme: {
        background: '#1a1a1a',
        foreground: '#e0e0e0',
        cursor: '#e0e0e0',
        cursorAccent: '#1a1a1a',
        selectionBackground: '#3a3a3a',
        black: '#1a1a1a',
        red: '#ff6b6b',
        green: '#69db7c',
        yellow: '#ffd43b',
        blue: '#74c0fc',
        magenta: '#da77f2',
        cyan: '#66d9e8',
        white: '#e0e0e0',
        brightBlack: '#4a4a4a',
        brightRed: '#ff8787',
        brightGreen: '#8ce99a',
        brightYellow: '#ffe066',
        brightBlue: '#a5d8ff',
        brightMagenta: '#e599f7',
        brightCyan: '#99e9f2',
        brightWhite: '#ffffff',
      },
      cursorBlink: true,
      cursorStyle: 'block',
      scrollback: 10000,
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    terminal.loadAddon(fitAddon);

    // Open terminal in container
    terminal.open(containerRef.current);

    // Store refs
    terminalInstanceRef.current = terminal;
    fitAddonInstanceRef.current = fitAddon;
    activeTerminalIdRef.current = terminalId;

    // Fit after a frame to ensure DOM is ready
    requestAnimationFrame(() => {
      try {
        fitAddon.fit();
      } catch (e) {
        console.warn('Initial fit error:', e);
      }
    });

    // Create backend terminal session
    try {
      const cols = terminal.cols || 80;
      const rows = terminal.rows || 24;

      await invoke('create_terminal', {
        id: terminalId,
        cwd: activeProject.path,
        cols,
        rows,
      });

      // Add to tabs
      setTabs((prev) => [...prev, { id: terminalId, name: terminalName }]);
      setActiveTabId(terminalId);

      // Handle terminal input - send to backend
      dataListenerRef.current = terminal.onData((data) => {
        if (activeTerminalIdRef.current === terminalId) {
          invoke('write_terminal', {
            id: terminalId,
            data,
          }).catch(console.error);
        }
      });

      // Listen for terminal output from backend
      if (unlistenRef.current) {
        unlistenRef.current();
      }
      unlistenRef.current = await listen<TerminalOutput>('terminal-output', (event) => {
        if (event.payload.id === activeTerminalIdRef.current && terminalInstanceRef.current) {
          terminalInstanceRef.current.write(event.payload.data);
        }
      });

      // Focus the terminal
      terminal.focus();

    } catch (error) {
      console.error('Failed to create terminal:', error);
      terminal.write(`\r\nFailed to create terminal: ${error}\r\n`);
    } finally {
      isCreatingRef.current = false;
    }
  }, [activeProject, tabs.length, cleanupTerminal]);

  // Close a terminal session
  const closeTerminal = useCallback(async (id: string) => {
    try {
      await invoke('close_terminal', { id });
    } catch (error) {
      console.error('Failed to close terminal:', error);
    }

    const newTabs = tabs.filter((t) => t.id !== id);
    setTabs(newTabs);

    // If closing active tab, switch to another or clean up
    if (activeTabId === id) {
      if (newTabs.length > 0) {
        // Switch to the last remaining tab
        const newActiveTab = newTabs[newTabs.length - 1];
        setActiveTabId(newActiveTab.id);
        activeTerminalIdRef.current = newActiveTab.id;
      } else {
        setActiveTabId(null);
        activeTerminalIdRef.current = null;
        cleanupTerminal();
      }
    }
  }, [activeTabId, tabs, cleanupTerminal]);

  // Handle window resize
  useEffect(() => {
    if (!isReady) return;

    const handleResize = () => {
      if (fitAddonInstanceRef.current && terminalInstanceRef.current) {
        try {
          fitAddonInstanceRef.current.fit();
          const cols = terminalInstanceRef.current.cols;
          const rows = terminalInstanceRef.current.rows;
          if (activeTerminalIdRef.current && cols && rows) {
            invoke('resize_terminal', {
              id: activeTerminalIdRef.current,
              cols,
              rows,
            }).catch(console.error);
          }
        } catch (e) {
          // Ignore resize errors during transitions
        }
      }
    };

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
  }, [isReady]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (unlistenRef.current) {
        unlistenRef.current();
      }
      cleanupTerminal();
    };
  }, [cleanupTerminal]);

  // Auto-create terminal when project is selected and ready
  useEffect(() => {
    if (activeProject && isReady && tabs.length === 0 && !hasCreatedInitialRef.current) {
      hasCreatedInitialRef.current = true;
      // Small delay to ensure container is mounted
      const timer = setTimeout(() => {
        createTerminal();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [activeProject?.id, isReady, tabs.length, createTerminal]);

  // Reset the initial creation flag when project changes
  useEffect(() => {
    hasCreatedInitialRef.current = false;
    setTabs([]);
    setActiveTabId(null);
    cleanupTerminal();
  }, [activeProject?.id, cleanupTerminal]);

  if (!activeProject) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#1a1a1a]">
        <div className="text-center">
          <TerminalIcon className="w-12 h-12 text-gray-600 mx-auto mb-3" />
          <p className="text-gray-400 text-sm">No project selected</p>
          <p className="text-gray-500 text-xs mt-1">Select a project to open a terminal</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-[#1a1a1a]">
      {/* Terminal tabs */}
      <div className="flex items-center gap-0.5 px-2 py-1 bg-[#252526] border-b border-[#3c3c3c]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTabId(tab.id);
              activeTerminalIdRef.current = tab.id;
            }}
            className={cn(
              'group flex items-center gap-1.5 px-3 py-1.5 rounded-t-md',
              'text-xs transition-colors',
              tab.id === activeTabId
                ? 'bg-[#1a1a1a] text-white'
                : 'text-gray-400 hover:bg-[#2d2d2d]'
            )}
          >
            <TerminalIcon className="w-3 h-3" />
            <span>{tab.name}</span>
            <span
              onClick={(e) => {
                e.stopPropagation();
                closeTerminal(tab.id);
              }}
              className={cn(
                'p-0.5 rounded hover:bg-gray-600',
                'opacity-0 group-hover:opacity-100 transition-opacity'
              )}
            >
              <X className="w-3 h-3" />
            </span>
          </button>
        ))}

        {/* New terminal button */}
        <button
          onClick={createTerminal}
          disabled={!isReady}
          className="p-1.5 text-gray-400 hover:text-white hover:bg-[#2d2d2d] rounded transition-colors disabled:opacity-50"
          title="New Terminal"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {/* Terminal container */}
      <div
        ref={containerRef}
        className="flex-1 p-2 overflow-hidden"
        onClick={() => terminalInstanceRef.current?.focus()}
      />
    </div>
  );
}
