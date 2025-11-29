import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { generateId } from '@/lib/utils';
import * as db from '@/lib/database';
import type { Conversation, Message } from '@carbon/shared/types';

// Re-export types
export type { Conversation, Message } from '@carbon/shared/types';

// Tauri API imports (lazy-loaded for non-Tauri environments)
let invoke: ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null = null;
let listen: ((event: string, handler: (event: { payload: unknown }) => void) => Promise<() => void>) | null = null;
let isTauriAvailable = false;

// Initialize Tauri APIs
async function initTauri() {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    // In Tauri 2.x, we try to import and use the API directly
    // It will throw if not in a Tauri context
    const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
    const { listen: tauriListen } = await import('@tauri-apps/api/event');

    // Test if we're actually in Tauri by making a simple call
    // The import succeeds in browser but calls will fail
    invoke = tauriInvoke;
    listen = tauriListen;
    isTauriAvailable = true;
    console.log('[ChatStore] Tauri APIs loaded successfully');
    return true;
  } catch (error) {
    console.log('[ChatStore] Not in Tauri environment:', error);
    return false;
  }
}

export interface ConversationGroup {
  label: string;
  conversations: {
    id: string;
    title: string;
    preview?: string;
    createdAt: string;
  }[];
}

// Event types from backend
export interface StreamEvent {
  event_type: string;
  data: {
    conversation_id?: string;
    content?: string;
    tool_id?: string;
    tool_name?: string;
    args?: Record<string, unknown>;
    result?: unknown;
    error?: string;
    tokens_in?: number;
    tokens_out?: number;
    cost_usd?: number;
    message_id?: string;
  };
}

interface ChatState {
  // Current conversation
  currentConversationId: string | null;
  conversations: Conversation[];
  messages: Message[];

  // Messages stored per conversation
  messagesByConversation: Record<string, Message[]>;

  // Streaming state
  isStreaming: boolean;
  streamingMessageId: string | null;

  // Backend connection state
  isInitialized: boolean;
  eventUnsubscribe: (() => void) | null;

  // Actions
  setCurrentConversation: (id: string | null) => void;
  createConversation: (projectId?: string) => Promise<string>;
  deleteConversation: (id: string) => Promise<void>;

  addMessage: (message: Omit<Message, 'id' | 'created_at' | 'sequence_number'>) => Promise<string>;
  updateMessage: (id: string, updates: Partial<Message>) => void;
  deleteMessage: (id: string) => Promise<void>;

  setStreaming: (isStreaming: boolean, messageId?: string | null) => void;
  appendToStreamingMessage: (content: string) => void;

  clearMessages: () => void;
  getConversationGroups: () => ConversationGroup[];
  startNewChat: () => void;

  // Backend integration
  initializeBackend: () => Promise<void>;
  sendMessageToBackend: (content: string, projectPath?: string) => Promise<void>;
  stopGeneration: () => Promise<void>;
  loadConversations: (projectId?: string) => Promise<void>;
  loadMessages: (conversationId: string) => Promise<void>;
  handleStreamEvent: (event: StreamEvent) => void;
}

// Helper function to get relative date label
function getDateLabel(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  if (date >= today) return 'Today';
  if (date >= yesterday) return 'Yesterday';
  if (date >= weekAgo) return 'This Week';
  return 'Older';
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      currentConversationId: null,
      conversations: [],
      messages: [],
      messagesByConversation: {},
      isStreaming: false,
      streamingMessageId: null,
      isInitialized: false,
      eventUnsubscribe: null,

      setCurrentConversation: (id) => {
        // Save current messages before switching
        const { currentConversationId, messages, messagesByConversation } = get();
        let updatedMessagesByConversation = messagesByConversation;

        if (currentConversationId && messages.length > 0) {
          updatedMessagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: messages,
          };
        }

        // Load messages for the new conversation
        const newMessages = id ? (updatedMessagesByConversation[id] || []) : [];

        set({
          currentConversationId: id,
          messages: newMessages,
          messagesByConversation: updatedMessagesByConversation,
        });

        // Load messages from database if we have an id
        if (id && isTauriAvailable) {
          get().loadMessages(id);
        }
      },

      createConversation: async (projectId) => {
        const id = generateId();
        const now = new Date().toISOString();
        const conversation: Conversation = {
          id,
          project_id: projectId ?? null,
          title: 'New conversation',
          created_at: now,
          updated_at: now,
          archived: false,
          pinned: false,
          message_count: 0,
          total_tokens_in: 0,
          total_tokens_out: 0,
          total_cost_usd: 0,
        };

        // Save current messages before creating new conversation
        const { currentConversationId, messages, messagesByConversation } = get();
        let updatedMessagesByConversation = messagesByConversation;

        if (currentConversationId && messages.length > 0) {
          updatedMessagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: messages,
          };
        }

        set({
          conversations: [conversation, ...get().conversations],
          currentConversationId: id,
          messages: [],
          messagesByConversation: updatedMessagesByConversation,
        });

        // Save to database
        if (isTauriAvailable) {
          try {
            await db.createConversation({
              id,
              title: conversation.title,
              project_id: projectId ?? null,
            });
          } catch (e) {
            console.warn('[ChatStore] Failed to save conversation to database:', e);
          }
        }

        return id;
      },

      deleteConversation: async (id) => {
        set((state) => {
          const { [id]: _, ...remainingMessages } = state.messagesByConversation;
          return {
            conversations: state.conversations.filter((c) => c.id !== id),
            currentConversationId:
              state.currentConversationId === id ? null : state.currentConversationId,
            messages: state.currentConversationId === id ? [] : state.messages,
            messagesByConversation: remainingMessages,
          };
        });

        // Delete from database
        if (isTauriAvailable) {
          try {
            await db.deleteConversation(id);
          } catch (e) {
            console.warn('[ChatStore] Failed to delete conversation from database:', e);
          }
        }
      },

      addMessage: async (message) => {
        const id = generateId();
        const now = new Date().toISOString();
        const newMessage: Message = {
          ...message,
          id,
          created_at: now,
          sequence_number: 0, // Will be set by database
        };

        const { currentConversationId, messages, messagesByConversation, conversations } = get();
        const updatedMessages = [...messages, newMessage];

        // Update messages and messagesByConversation together
        const updates: Partial<ChatState> = {
          messages: updatedMessages,
        };

        if (currentConversationId) {
          updates.messagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: updatedMessages,
          };
          updates.conversations = conversations.map((c) =>
            c.id === currentConversationId
              ? {
                  ...c,
                  updated_at: now,
                  message_count: c.message_count + 1,
                  title:
                    c.message_count === 0 && message.role === 'user'
                      ? message.content.slice(0, 50)
                      : c.title,
                }
              : c
          );
        }

        set(updates);

        // Save to database
        if (isTauriAvailable && currentConversationId) {
          try {
            await db.addMessage({
              id,
              conversation_id: currentConversationId,
              role: message.role,
              content: message.content,
              thinking: message.thinking ?? null,
              model_provider: message.model_provider ?? null,
              model_name: message.model_name ?? null,
              tokens_in: message.tokens_in ?? null,
              tokens_out: message.tokens_out ?? null,
              cost_usd: message.cost_usd ?? null,
              latency_ms: message.latency_ms ?? null,
              parent_id: message.parent_id ?? null,
            });

            // Update conversation title if it's the first user message
            const conv = conversations.find(c => c.id === currentConversationId);
            if (conv && conv.message_count === 0 && message.role === 'user') {
              await db.updateConversation(currentConversationId, {
                title: message.content.slice(0, 50),
              });
            }
          } catch (e) {
            console.warn('[ChatStore] Failed to save message to database:', e);
          }
        }

        return id;
      },

      updateMessage: (id, updates) => {
        const { currentConversationId, messages, messagesByConversation } = get();
        const updatedMessages = messages.map((m) =>
          m.id === id ? { ...m, ...updates } : m
        );

        const stateUpdates: Partial<ChatState> = {
          messages: updatedMessages,
        };

        if (currentConversationId) {
          stateUpdates.messagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: updatedMessages,
          };
        }

        set(stateUpdates);

        // Note: We don't persist every update to avoid excessive DB writes during streaming
        // The final message state is saved when streaming completes
      },

      deleteMessage: async (id) => {
        const { currentConversationId, messages, messagesByConversation } = get();
        const updatedMessages = messages.filter((m) => m.id !== id);

        const stateUpdates: Partial<ChatState> = {
          messages: updatedMessages,
        };

        if (currentConversationId) {
          stateUpdates.messagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: updatedMessages,
          };
        }

        set(stateUpdates);

        // Delete from database
        if (isTauriAvailable) {
          try {
            await db.deleteMessage(id);
          } catch (e) {
            console.warn('[ChatStore] Failed to delete message from database:', e);
          }
        }
      },

      setStreaming: (isStreaming, messageId = null) => {
        set({ isStreaming, streamingMessageId: messageId });
      },

      appendToStreamingMessage: (content) => {
        const { streamingMessageId, messages, currentConversationId, messagesByConversation } = get();
        if (!streamingMessageId) return;

        const updatedMessages = messages.map((m) =>
          m.id === streamingMessageId ? { ...m, content: m.content + content } : m
        );

        const stateUpdates: Partial<ChatState> = {
          messages: updatedMessages,
        };

        if (currentConversationId) {
          stateUpdates.messagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: updatedMessages,
          };
        }

        set(stateUpdates);
      },

      clearMessages: () => {
        set({ messages: [], streamingMessageId: null, isStreaming: false });
      },

      startNewChat: () => {
        // Save current messages before starting new chat
        const { currentConversationId, messages, messagesByConversation } = get();
        let updatedMessagesByConversation = messagesByConversation;

        if (currentConversationId && messages.length > 0) {
          updatedMessagesByConversation = {
            ...messagesByConversation,
            [currentConversationId]: messages,
          };
        }

        // Clear current conversation without creating a new one
        set({
          currentConversationId: null,
          messages: [],
          messagesByConversation: updatedMessagesByConversation,
          streamingMessageId: null,
          isStreaming: false,
        });
      },

      getConversationGroups: () => {
        const { conversations } = get();
        const groups: Record<string, ConversationGroup['conversations']> = {};

        // Sort by updated_at descending
        const sorted = [...conversations].sort(
          (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );

        for (const conv of sorted) {
          const label = getDateLabel(conv.updated_at);
          if (!groups[label]) {
            groups[label] = [];
          }
          groups[label].push({
            id: conv.id,
            title: conv.title,
            preview: conv.summary ?? undefined,
            createdAt: conv.created_at,
          });
        }

        // Return in order: Today, Yesterday, This Week, Older
        const orderedLabels = ['Today', 'Yesterday', 'This Week', 'Older'];
        return orderedLabels
          .filter((label) => groups[label]?.length > 0)
          .map((label) => ({
            label,
            conversations: groups[label],
          }));
      },

      // Backend integration methods
      initializeBackend: async () => {
        const { isInitialized, eventUnsubscribe } = get();
        if (isInitialized) {
          console.log('[ChatStore] Already initialized, invoke available:', !!invoke);
          return;
        }

        console.log('[ChatStore] Initializing backend...');
        const tauriAvailable = await initTauri();
        console.log('[ChatStore] Tauri available:', tauriAvailable, 'invoke:', !!invoke, 'listen:', !!listen);

        if (!tauriAvailable || !listen) {
          console.log('[ChatStore] Tauri not available, running in browser mode');
          set({ isInitialized: true });
          return;
        }

        // Subscribe to agent events
        console.log('[ChatStore] Subscribing to agent:event...');
        const unsubscribe = await listen('agent:event', (event) => {
          console.log('[ChatStore] Received event:', event.payload);
          const streamEvent = event.payload as StreamEvent;
          get().handleStreamEvent(streamEvent);
        });

        // Clean up previous subscriptions if any
        if (eventUnsubscribe) {
          eventUnsubscribe();
        }

        set({
          isInitialized: true,
          eventUnsubscribe: unsubscribe,
        });
        console.log('[ChatStore] Backend initialized successfully');

        // Load conversations from database
        await get().loadConversations();
      },

      sendMessageToBackend: async (content: string, projectPath?: string) => {
        const { currentConversationId, createConversation, addMessage, isInitialized } = get();

        console.log('[ChatStore] sendMessageToBackend called, invoke available:', !!invoke, 'isInitialized:', isInitialized);

        // If not initialized yet, try to initialize now
        if (!invoke && !isInitialized) {
          console.log('[ChatStore] Not initialized, attempting initialization...');
          await get().initializeBackend();
        }

        if (!invoke) {
          throw new Error('Tauri not available');
        }

        // Create conversation if needed
        let conversationId = currentConversationId;
        if (!conversationId) {
          conversationId = await createConversation();
          console.log('[ChatStore] Created new conversation:', conversationId);
        }

        try {
          // Add user message
          await addMessage({
            conversation_id: conversationId,
            role: 'user',
            content,
          });
          console.log('[ChatStore] Added user message');

          // Use native Carbon agent for AI chat
          const assistantMessageId = await addMessage({
            conversation_id: conversationId,
            role: 'assistant',
            content: '',
            thinking: 'Processing...',
          });
          console.log('[ChatStore] Created assistant placeholder:', assistantMessageId);

          set({ isStreaming: true, streamingMessageId: assistantMessageId });

          console.log('[ChatStore] Calling send_message command...');
          const result = await invoke('send_message', {
            request: {
              conversation_id: conversationId,
              content,
              project_path: projectPath,
            },
          });
          console.log('[ChatStore] send_message returned:', result);
        } catch (error) {
          console.error('[ChatStore] Failed to send message:', error);
          set({
            isStreaming: false,
            streamingMessageId: null,
          });
          throw error;
        }
      },

      stopGeneration: async () => {
        const { currentConversationId } = get();
        if (!invoke || !currentConversationId) return;

        try {
          await invoke('stop_generation', {
            conversation_id: currentConversationId,
          });
        } catch (error) {
          console.error('Failed to stop generation:', error);
        }

        set({ isStreaming: false, streamingMessageId: null });
      },

      loadConversations: async (projectId?: string) => {
        if (!isTauriAvailable) return;

        try {
          const conversations = await db.getConversations(projectId);
          set({ conversations: conversations as Conversation[] });
        } catch (error) {
          console.error('Failed to load conversations:', error);
        }
      },

      loadMessages: async (conversationId: string) => {
        const { messagesByConversation } = get();

        // Always set current conversation and load from cache first
        const cachedMessages = messagesByConversation[conversationId] || [];
        set({
          currentConversationId: conversationId,
          messages: cachedMessages,
        });

        // Then try to load from database if Tauri is available
        if (!isTauriAvailable) return;

        try {
          const messages = await db.getMessages(conversationId);
          set({
            messages: messages as Message[],
            messagesByConversation: {
              ...get().messagesByConversation,
              [conversationId]: messages as Message[],
            },
          });
        } catch (error) {
          console.error('Failed to load messages:', error);
        }
      },

      handleStreamEvent: (event: StreamEvent) => {
        const { streamingMessageId, messages } = get();

        switch (event.event_type) {
          case 'start':
            // Stream started, assistant message already created
            break;

          case 'thinking':
            if (streamingMessageId) {
              get().updateMessage(streamingMessageId, {
                thinking: event.data.content,
              });
            }
            break;

          case 'delta':
            if (streamingMessageId && event.data.content) {
              const message = messages.find((m) => m.id === streamingMessageId);
              if (message) {
                get().updateMessage(streamingMessageId, {
                  content: message.content + event.data.content,
                  thinking: undefined, // Clear thinking when content starts
                });
              }
            }
            break;

          case 'tool_start':
            // Tool execution started - handled by agentStore
            break;

          case 'tool_complete':
            // Tool execution completed - handled by agentStore
            break;

          case 'tool_error':
            // Tool execution errored - handled by agentStore
            break;

          case 'approval_required':
            // Tool needs approval - handled by agentStore
            break;

          case 'complete':
            if (streamingMessageId) {
              const finalUpdates: Partial<Message> = {
                tokens_in: event.data.tokens_in,
                tokens_out: event.data.tokens_out,
                cost_usd: event.data.cost_usd,
              };
              get().updateMessage(streamingMessageId, finalUpdates);

              // Save final message state to database
              if (isTauriAvailable) {
                const message = get().messages.find(m => m.id === streamingMessageId);
                if (message) {
                  db.updateMessage(streamingMessageId, {
                    content: message.content,
                    tokens_in: event.data.tokens_in ?? null,
                    tokens_out: event.data.tokens_out ?? null,
                    cost_usd: event.data.cost_usd ?? null,
                  }).catch(e => console.warn('[ChatStore] Failed to update message in database:', e));
                }
              }
            }
            set({ isStreaming: false, streamingMessageId: null });
            break;

          case 'error':
            if (streamingMessageId) {
              get().updateMessage(streamingMessageId, {
                content: `Error: ${event.data.error}`,
                thinking: undefined,
              });
            }
            set({ isStreaming: false, streamingMessageId: null });
            break;

          case 'stopped':
            set({ isStreaming: false, streamingMessageId: null });
            break;
        }
      },
    }),
    {
      name: 'carbon-chat',
      partialize: (state) => ({
        conversations: state.conversations,
        currentConversationId: state.currentConversationId,
        messagesByConversation: state.messagesByConversation,
      }),
      onRehydrateStorage: () => (state) => {
        // Load messages for current conversation after rehydration
        if (state?.currentConversationId && state?.messagesByConversation) {
          const messages = state.messagesByConversation[state.currentConversationId] || [];
          useChatStore.setState({ messages });
        }
      },
    }
  )
);
