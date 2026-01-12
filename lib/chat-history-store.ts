/**
 * Chat History Store
 * 
 * Zustand store for managing chat sessions with localStorage persistence.
 * Features:
 * - Auto-save sessions to localStorage after each change
 * - Maximum 50 sessions stored (oldest auto-deleted)
 * - Debounced saves to prevent excessive writes
 * - Session CRUD operations
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { useShallow } from "zustand/shallow";
import { nanoid } from "nanoid";
import { useMemo } from "react";
import type { 
  ChatMessage, 
  ChatSession, 
  SerializableChatSession,
} from "./types";

// =============================================================================
// Constants
// =============================================================================

const MAX_SESSIONS = 50;
const STORAGE_KEY = "study-assistant-chat-history";

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Serialize a ChatSession for localStorage
 */
function serializeSession(session: ChatSession): SerializableChatSession {
  return {
    ...session,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    messages: session.messages.map((msg) => ({
      ...msg,
      createdAt: msg.createdAt.toISOString(),
    })),
  };
}

/**
 * Deserialize a ChatSession from localStorage
 */
function deserializeSession(session: SerializableChatSession): ChatSession {
  return {
    ...session,
    createdAt: new Date(session.createdAt),
    updatedAt: new Date(session.updatedAt),
    messages: session.messages.map((msg) => ({
      ...msg,
      createdAt: new Date(msg.createdAt),
    })),
  };
}

/**
 * Generate a title from the first user message
 */
function generateSessionTitle(messages: ChatMessage[]): string {
  const firstUserMessage = messages.find((m) => m.role === "user");
  if (!firstUserMessage) return "New Chat";
  
  const content = firstUserMessage.content.trim();
  if (content.length <= 50) return content;
  return content.slice(0, 47) + "...";
}

/**
 * Extract unique document sources from messages
 */
function extractDocumentSources(messages: ChatMessage[]): string[] {
  const sources = new Set<string>();
  
  for (const message of messages) {
    if (message.sources) {
      for (const source of message.sources) {
        sources.add(source.source);
      }
    }
  }
  
  return Array.from(sources);
}

// =============================================================================
// Store Types
// =============================================================================

interface ChatHistoryState {
  // State
  sessions: ChatSession[];
  currentSessionId: string | null;
  isHistoryOpen: boolean;
  
  // Computed
  currentSession: ChatSession | null;
  
  // Actions - Session Management
  createSession: () => string;
  deleteSession: (sessionId: string) => void;
  renameSession: (sessionId: string, newTitle: string) => void;
  switchSession: (sessionId: string) => void;
  clearAllSessions: () => void;
  
  // Actions - Message Management
  updateSessionMessages: (messages: ChatMessage[]) => void;
  
  // Actions - UI
  setHistoryOpen: (isOpen: boolean) => void;
  toggleHistory: () => void;
}

// =============================================================================
// Store Implementation
// =============================================================================

export const useChatHistoryStore = create<ChatHistoryState>()(
  persist(
    (set, get) => ({
      // Initial state
      sessions: [],
      currentSessionId: null,
      isHistoryOpen: false,
      
      // Computed getter for current session
      get currentSession() {
        const state = get();
        if (!state.currentSessionId) return null;
        return state.sessions.find((s) => s.id === state.currentSessionId) || null;
      },
      
      // Create a new session
      createSession: () => {
        const newSession: ChatSession = {
          id: nanoid(),
          title: "New Chat",
          messages: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          documentSources: [],
          messageCount: 0,
        };
        
        set((state) => {
          let sessions = [newSession, ...state.sessions];
          
          // Enforce maximum session limit
          if (sessions.length > MAX_SESSIONS) {
            sessions = sessions.slice(0, MAX_SESSIONS);
          }
          
          return {
            sessions,
            currentSessionId: newSession.id,
          };
        });
        
        return newSession.id;
      },
      
      // Delete a session
      deleteSession: (sessionId: string) => {
        set((state) => {
          const sessions = state.sessions.filter((s) => s.id !== sessionId);
          
          // If we deleted the current session, switch to the first available
          let currentSessionId = state.currentSessionId;
          if (currentSessionId === sessionId) {
            currentSessionId = sessions.length > 0 ? sessions[0].id : null;
          }
          
          return { sessions, currentSessionId };
        });
      },
      
      // Rename a session
      renameSession: (sessionId: string, newTitle: string) => {
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === sessionId
              ? { ...s, title: newTitle.trim() || "Untitled", updatedAt: new Date() }
              : s
          ),
        }));
      },
      
      // Switch to a different session
      switchSession: (sessionId: string) => {
        const session = get().sessions.find((s) => s.id === sessionId);
        if (session) {
          set({ currentSessionId: sessionId, isHistoryOpen: false });
        }
      },
      
      // Clear all sessions
      clearAllSessions: () => {
        set({ sessions: [], currentSessionId: null });
      },
      
      // Update messages in the current session
      updateSessionMessages: (messages: ChatMessage[]) => {
        const { currentSessionId, sessions } = get();
        
        // If no current session, create one first
        if (!currentSessionId) {
          const newId = get().createSession();
          set((state) => ({
            sessions: state.sessions.map((s) =>
              s.id === newId
                ? {
                    ...s,
                    messages,
                    title: generateSessionTitle(messages),
                    documentSources: extractDocumentSources(messages),
                    messageCount: messages.length,
                    updatedAt: new Date(),
                  }
                : s
            ),
          }));
          return;
        }
        
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === currentSessionId
              ? {
                  ...s,
                  messages,
                  // Update title if this is the first message
                  title: s.messages.length === 0 ? generateSessionTitle(messages) : s.title,
                  documentSources: extractDocumentSources(messages),
                  messageCount: messages.length,
                  updatedAt: new Date(),
                }
              : s
          ),
        }));
      },
      
      // UI Actions
      setHistoryOpen: (isOpen: boolean) => {
        set({ isHistoryOpen: isOpen });
      },
      
      toggleHistory: () => {
        set((state) => ({ isHistoryOpen: !state.isHistoryOpen }));
      },
    }),
    {
      name: STORAGE_KEY,
      storage: {
        getItem: (name: string) => {
          const str = localStorage.getItem(name);
          if (!str) return null;
          
          try {
            const parsed = JSON.parse(str);
            return {
              state: {
                sessions: parsed.state.sessions.map(deserializeSession),
                currentSessionId: parsed.state.currentSessionId,
              },
              version: parsed.version,
            };
          } catch {
            return null;
          }
        },
        setItem: (name: string, value: { state: { sessions: ChatSession[]; currentSessionId: string | null }; version?: number }) => {
          const serializedSessions = value.state.sessions.map(serializeSession);
          const serialized = JSON.stringify({
            state: {
              sessions: serializedSessions,
              currentSessionId: value.state.currentSessionId,
            },
            version: value.version,
          });
          localStorage.setItem(name, serialized);
        },
        removeItem: (name: string) => {
          localStorage.removeItem(name);
        },
      },
      
      // Partialize: only persist sessions and currentSessionId
      partialize: (state) => ({
        sessions: state.sessions,
        currentSessionId: state.currentSessionId,
      }),
    }
  )
);

// =============================================================================
// Selector Hooks
// =============================================================================

/**
 * Get the current session's messages
 * Uses useShallow to prevent infinite loops from new array references
 */
export function useCurrentSessionMessages(): ChatMessage[] {
  const currentSessionId = useChatHistoryStore((state) => state.currentSessionId);
  const sessions = useChatHistoryStore(useShallow((state) => state.sessions));
  
  return useMemo(() => {
    if (!currentSessionId) return [];
    const session = sessions.find((s) => s.id === currentSessionId);
    return session?.messages || [];
  }, [currentSessionId, sessions]);
}

/**
 * Get all sessions sorted by last updated
 * Uses useShallow to prevent infinite loops from new array references
 */
export function useSortedSessions(): ChatSession[] {
  const sessions = useChatHistoryStore(useShallow((state) => state.sessions));
  
  return useMemo(() => 
    [...sessions].sort(
      (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
    ),
    [sessions]
  );
}

/**
 * Check if a session exists
 */
export function useHasSession(sessionId: string): boolean {
  return useChatHistoryStore((state) =>
    state.sessions.some((s) => s.id === sessionId)
  );
}
