'use client';

import { useState, useCallback, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import { invoke } from '@tauri-apps/api/core';
import { TitleBar, StatusBar, Sidebar, MainArea, TabBar, SplitView } from '@/components/layout';
import { ChatView } from '@/components/chat';
import { FileExplorer } from '@/components/files';
import { TerminalView } from '@/components/terminal';
import { GenerateView } from '@/components/generate';
import { AgentsView } from '@/components/agents';
import { DiffTheater } from '@/components/diff';
import { SettingsModal, type SettingsTab } from '@/components/settings/SettingsModal';
import { useSettingsStore } from '@/stores/settingsStore';
import { MemoryModal } from '@/components/memory';
import { SearchModal } from '@/components/search';
import { SessionPanel, PresenceCursors } from '@/components/collab';
import { Onboarding } from '@/components/onboarding';
import { ToolApprovalModal } from '@/components/agent/ToolApprovalModal';
import { CodingAgentPanel, type AgentSession } from '@/components/coding-agents';
import { useChatStore } from '@/stores/chatStore';
import { useAgentStore } from '@/stores/agentStore';
import { useProjectStore } from '@/stores/projectStore';
import { useMemoryStore } from '@/stores/memoryStore';
import { useSearchStore } from '@/stores/searchStore';
import { useCollabStore } from '@/stores/collabStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useLayoutStore } from '@/stores/layoutStore';
import { useCollabCursor } from '@/hooks';
import { HydrationBoundary } from '@/components/providers/HydrationBoundary';
import type { FileChange, FileAttachment, FrameworkId } from '@carbon/shared/types';

export default function HomePage() {
  const {
    messages,
    isStreaming,
    streamingMessageId,
    addMessage,
    setStreaming,
    createConversation,
    currentConversationId,
    setCurrentConversation,
    getConversationGroups,
    startNewChat,
    deleteConversation,
    initializeBackend: initChatBackend,
    sendMessageToBackend,
    stopGeneration,
    loadMessages,
  } = useChatStore();

  const {
    status,
    pendingApproval,
    currentTool,
    thinking,
    approveToolCall,
    rejectToolCall,
    initializeBackend: initAgentBackend,
  } = useAgentStore();

  const {
    projects,
    activeProjectId,
    setActiveProject,
    addProject,
    removeProject,
  } = useProjectStore();

  const { getMemoryCount } = useMemoryStore();
  const { isOpen: showSearch, openSearch, closeSearch } = useSearchStore();
  const { defaultModel } = useSettingsStore();

  const {
    currentSession,
    participants,
    myId,
  } = useCollabStore();

  const {
    hasCompletedOnboarding,
    completeOnboarding,
  } = useOnboardingStore();

  const { activeTab, setActiveTab } = useLayoutStore();

  // Enable cursor tracking for collaboration
  useCollabCursor();

  // Initialize backend connections
  useEffect(() => {
    const initBackend = async () => {
      await initChatBackend();
      await initAgentBackend();
    };
    initBackend();
  }, [initChatBackend, initAgentBackend]);

  // Keyboard shortcut for search (Cmd+K / Ctrl+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        openSearch();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [openSearch]);

  // Handle onboarding completion
  const handleOnboardingComplete = useCallback(() => {
    completeOnboarding();
  }, [completeOnboarding]);

  const [diffFiles, setDiffFiles] = useState<FileChange[]>([]);
  const [showDiffTheater, setShowDiffTheater] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [showCollab, setShowCollab] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('api-keys');

  // Track usage for status bar
  const [totalTokens, setTotalTokens] = useState(0);
  const [totalCost, setTotalCost] = useState(0);

  // Coding Agent Panel state
  const [showAgentPanel, setShowAgentPanel] = useState(false);
  const [agentSessions, setAgentSessions] = useState<AgentSession[]>([]);
  const [activeAgentSessionId, setActiveAgentSessionId] = useState<string | null>(null);
  const [detectedFrameworks, setDetectedFrameworks] = useState<FrameworkId[]>([]);

  // Detect installed frameworks on mount
  useEffect(() => {
    const detectFrameworks = async () => {
      const frameworks: FrameworkId[] = [];
      const checks = [
        { id: 'claude-code' as FrameworkId, command: 'claude' },
        { id: 'gemini-cli' as FrameworkId, command: 'gemini' },
      ];

      for (const fw of checks) {
        try {
          const installed = await invoke('check_framework_installed', { command: fw.command });
          if (installed) {
            frameworks.push(fw.id);
          }
        } catch {
          // Framework not installed or check failed
        }
      }
      setDetectedFrameworks(frameworks);
    };
    detectFrameworks();
  }, []);

  // Handle launching a new coding agent
  const handleLaunchAgent = useCallback((framework: FrameworkId) => {
    const sessionId = `agent-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const activeProject = projects.find((p) => p.id === activeProjectId);

    const newSession: AgentSession = {
      id: sessionId,
      framework,
      projectPath: activeProject?.path,
      createdAt: new Date(),
      hasExited: false,
    };

    setAgentSessions((prev) => [...prev, newSession]);
    setActiveAgentSessionId(sessionId);
    setShowAgentPanel(true);
  }, [projects, activeProjectId]);

  // Handle closing an agent session
  const handleCloseAgentSession = useCallback((sessionId: string) => {
    setAgentSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== sessionId);
      // If we closed the active session, switch to another one
      if (activeAgentSessionId === sessionId && remaining.length > 0) {
        setActiveAgentSessionId(remaining[remaining.length - 1].id);
      } else if (remaining.length === 0) {
        setActiveAgentSessionId(null);
        setShowAgentPanel(false);
      }
      return remaining;
    });
  }, [activeAgentSessionId]);

  // Handle closing the agent panel
  const handleCloseAgentPanel = useCallback(() => {
    setShowAgentPanel(false);
  }, []);

  // Handle sending a message
  const handleSend = useCallback(async (content: string, attachments?: FileAttachment[]) => {
    // Get the current project path if a project is active
    const activeProject = projects.find((p) => p.id === activeProjectId);
    const projectPath = activeProject?.path;

    try {
      // Use backend if available
      await sendMessageToBackend(content, projectPath);
    } catch (error) {
      // Check if error is "Tauri not available" - then use fallback
      const errorMsg = String(error);
      if (errorMsg.includes('Tauri not available')) {
        console.log('Tauri not available, using fallback UI');

        // Fallback for non-Tauri environment
        let conversationId = currentConversationId;
        if (!conversationId) {
          conversationId = await createConversation(activeProjectId || undefined);
        }

        // Add user message with attachments
        await addMessage({
          conversation_id: conversationId,
          role: 'user',
          content,
          attachments,
        });

        // Create assistant message placeholder
        const assistantMessageId = await addMessage({
          conversation_id: conversationId,
          role: 'assistant',
          content: '',
          thinking: 'Processing your request...',
        });

        setStreaming(true, assistantMessageId);

        // Placeholder response for non-Tauri environment
        const attachmentInfo = attachments?.length
          ? `\n\n**Attachments received:** ${attachments.map((a) => a.name).join(', ')}`
          : '';

        const placeholderResponse = `I received your message: "${content.slice(0, 50)}${content.length > 50 ? '...' : ''}"${attachmentInfo}

**Note:** The AI backend is not yet connected. To enable AI responses:

1. Configure your API key in **Settings → API Keys**
2. Select a model in **Settings → Models**
3. The Tauri backend will handle the actual AI communication

This is a UI preview of what the response will look like once connected.`;

        useChatStore.getState().updateMessage(assistantMessageId, {
          content: placeholderResponse,
          thinking: undefined,
          model_name: defaultModel.model,
        });

        setStreaming(false, null);
      } else {
        // Real error from backend - show error in UI
        console.error('Failed to send message:', error);

        // Update the streaming message with the error
        const { streamingMessageId } = useChatStore.getState();
        if (streamingMessageId) {
          useChatStore.getState().updateMessage(streamingMessageId, {
            content: `Error: ${errorMsg}`,
            thinking: undefined,
          });
        }
        setStreaming(false, null);
      }
    }
  }, [sendMessageToBackend, projects, activeProjectId, currentConversationId, createConversation, addMessage, setStreaming, defaultModel.model]);

  // Handle stopping generation
  const handleStop = useCallback(async () => {
    await stopGeneration();
  }, [stopGeneration]);

  // Handle new chat - just clear state, don't create conversation until message is sent
  const handleNewChat = useCallback(() => {
    startNewChat();
  }, [startNewChat]);

  // Handle selecting a conversation
  const handleSelectConversation = useCallback(async (id: string) => {
    await loadMessages(id);
  }, [loadMessages]);

  // Handle deleting a conversation
  const handleDeleteConversation = useCallback((id: string) => {
    deleteConversation(id);
  }, [deleteConversation]);

  // Handle selecting a project
  const handleSelectProject = useCallback((id: string) => {
    setActiveProject(id);
  }, [setActiveProject]);

  // Handle adding a new project
  const handleAddProject = useCallback((name: string, path: string) => {
    const projectId = addProject(name, path);
    setActiveProject(projectId);
  }, [addProject, setActiveProject]);

  // Get project list formatted for sidebar
  const projectsForSidebar = projects.map((p) => ({
    id: p.id,
    name: p.name,
    path: p.path,
    isActive: p.id === activeProjectId,
  }));

  // Get conversation groups
  const conversationGroups = getConversationGroups();

  // Diff theater handlers
  const handleAcceptDiff = useCallback(async (index: number) => {
    const file = diffFiles[index];
    if (!file) return;

    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('write_file', { path: file.path, content: file.content });

      // Remove accepted diff from list
      setDiffFiles((prev) => prev.filter((_, i) => i !== index));
    } catch (error) {
      // Non-Tauri environment - just remove from list
      setDiffFiles((prev) => prev.filter((_, i) => i !== index));
    }
  }, [diffFiles]);

  const handleRejectDiff = useCallback((index: number) => {
    // Remove rejected diff from list without applying
    setDiffFiles((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleEditDiff = useCallback((index: number) => {
    // For now, editing is not implemented - would open a modal editor
  }, []);

  const handleAcceptAllDiffs = useCallback(async () => {
    try {
      const { invoke } = await import('@tauri-apps/api/core');

      // Apply all diffs
      for (const file of diffFiles) {
        await invoke('write_file', { path: file.path, content: file.content });
      }
    } catch {
      // Non-Tauri environment - no-op
    }

    setDiffFiles([]);
    setShowDiffTheater(false);
  }, [diffFiles]);

  return (
    <HydrationBoundary>
      {/* Onboarding Flow */}
      <AnimatePresence>
        {!hasCompletedOnboarding && (
          <Onboarding onComplete={handleOnboardingComplete} />
        )}
      </AnimatePresence>

      <div className="h-screen flex flex-col">
        <TitleBar title="Carbon" />

        <div className="flex-1 flex overflow-hidden">
          <Sidebar
            projects={projectsForSidebar}
            conversationGroups={conversationGroups}
            memoryCount={getMemoryCount()}
            onNewChat={handleNewChat}
            onSelectConversation={handleSelectConversation}
            onDeleteConversation={handleDeleteConversation}
            onSelectProject={handleSelectProject}
            onDeleteProject={removeProject}
            onAddProject={handleAddProject}
            onOpenSettings={() => {
              setSettingsTab('api-keys');
              setShowSettings(true);
            }}
            onEditMemory={() => setShowMemory(true)}
            onOpenSearch={openSearch}
          />

          <MainArea>
            <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

            {/* Tab content with optional split view for chat */}
            {activeTab === 'chat' && (
              <SplitView
                left={
                  <ChatView
                    messages={messages}
                    onSend={handleSend}
                    onStop={handleStop}
                    isLoading={isStreaming}
                    streamingMessageId={streamingMessageId ?? undefined}
                    collaborators={currentSession ? participants.filter((p) => p.isOnline).length : 0}
                    onCollabClick={() => setShowCollab(!showCollab)}
                    currentModel={defaultModel.model}
                    onModelClick={() => {
                      setSettingsTab('models');
                      setShowSettings(true);
                    }}
                    projectPath={projects.find((p) => p.id === activeProjectId)?.path}
                    detectedFrameworks={detectedFrameworks}
                    onLaunchAgent={handleLaunchAgent}
                  />
                }
                right={
                  showAgentPanel ? (
                    <CodingAgentPanel
                      sessions={agentSessions}
                      activeSessionId={activeAgentSessionId}
                      onSessionSelect={setActiveAgentSessionId}
                      onSessionClose={handleCloseAgentSession}
                      onNewSession={handleLaunchAgent}
                      onClose={handleCloseAgentPanel}
                      projectPath={projects.find((p) => p.id === activeProjectId)?.path}
                      detectedFrameworks={detectedFrameworks}
                    />
                  ) : null
                }
              />
            )}

            {activeTab === 'files' && <FileExplorer />}

            {activeTab === 'terminal' && <TerminalView />}

            {activeTab === 'generate' && (
              <GenerateView
                onOpenSettings={(tab) => {
                  setSettingsTab(tab as SettingsTab);
                  setShowSettings(true);
                }}
              />
            )}

            {activeTab === 'agents' && <AgentsView />}
          </MainArea>
        </div>

        <StatusBar
          model={defaultModel.model}
          tokensUsed={totalTokens}
          costUsd={totalCost}
          agentStatus={isStreaming ? 'thinking' : status}
          isOnline
        />

        {/* Diff Theater */}
        <DiffTheater
          isOpen={showDiffTheater}
          onClose={() => setShowDiffTheater(false)}
          files={diffFiles}
          onAccept={handleAcceptDiff}
          onReject={handleRejectDiff}
          onEdit={handleEditDiff}
          onAcceptAll={handleAcceptAllDiffs}
        />

        {/* Settings Modal */}
        <SettingsModal
          isOpen={showSettings}
          onClose={() => setShowSettings(false)}
          initialTab={settingsTab}
        />

        {/* Memory Modal */}
        <MemoryModal
          isOpen={showMemory}
          onClose={() => setShowMemory(false)}
        />

        {/* Search Modal */}
        <SearchModal
          isOpen={showSearch}
          onClose={closeSearch}
        />

        {/* Collaboration Panel */}
        {showCollab && (
          <div className="fixed right-4 top-16 bottom-16 z-40">
            <SessionPanel
              isOpen={showCollab}
              onClose={() => setShowCollab(false)}
            />
          </div>
        )}

        {/* Presence Cursors for collaboration */}
        {currentSession && (
          <PresenceCursors
            participants={participants}
            currentUserId={myId}
          />
        )}

        {/* Tool Approval Modal */}
        <ToolApprovalModal
          isOpen={!!pendingApproval}
          tool={pendingApproval}
          onApprove={(remember) => approveToolCall(remember)}
          onReject={() => rejectToolCall()}
        />
      </div>
    </HydrationBoundary>
  );
}
