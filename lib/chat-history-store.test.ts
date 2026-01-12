/**
 * Tests for the Chat History Store
 * 
 * Tests the core functionality of:
 * - Session management (create, delete, rename, switch)
 * - Message management
 * - Persistence
 */

import { describe, it, expect, beforeEach, vi } from "vitest";

// Mock localStorage before importing the store
const mockStorage: Record<string, string> = {};
vi.spyOn(Storage.prototype, "getItem").mockImplementation((key) => mockStorage[key] || null);
vi.spyOn(Storage.prototype, "setItem").mockImplementation((key, value) => {
  mockStorage[key] = value;
});
vi.spyOn(Storage.prototype, "removeItem").mockImplementation((key) => {
  delete mockStorage[key];
});

// Import the store after mocking
import { useChatHistoryStore } from "@/lib/chat-history-store";
import type { ChatMessage } from "@/lib/types";

describe("Chat History Store", () => {
  beforeEach(() => {
    // Clear the store state before each test
    useChatHistoryStore.setState({
      sessions: [],
      currentSessionId: null,
      isHistoryOpen: false,
    });
    // Clear mock storage
    Object.keys(mockStorage).forEach((key) => delete mockStorage[key]);
  });

  describe("Session Management", () => {
    it("should create a new session", () => {
      const store = useChatHistoryStore.getState();
      
      const sessionId = store.createSession();

      const state = useChatHistoryStore.getState();
      expect(state.sessions).toHaveLength(1);
      expect(state.sessions[0].id).toBe(sessionId);
      expect(state.sessions[0].title).toBe("New Chat");
      expect(state.sessions[0].messages).toHaveLength(0);
      expect(state.currentSessionId).toBe(sessionId);
    });

    it("should limit sessions to MAX_SESSIONS (50)", () => {
      const store = useChatHistoryStore.getState();
      
      // Create 55 sessions
      for (let i = 0; i < 55; i++) {
        store.createSession();
      }

      const state = useChatHistoryStore.getState();
      expect(state.sessions.length).toBeLessThanOrEqual(50);
    });

    it("should delete a session", () => {
      const store = useChatHistoryStore.getState();
      const sessionId = store.createSession();
      
      expect(useChatHistoryStore.getState().sessions).toHaveLength(1);
      
      store.deleteSession(sessionId);
      
      expect(useChatHistoryStore.getState().sessions).toHaveLength(0);
      expect(useChatHistoryStore.getState().currentSessionId).toBeNull();
    });

    it("should switch to another session when current is deleted", () => {
      const store = useChatHistoryStore.getState();
      const session1Id = store.createSession();
      const session2Id = store.createSession();
      
      // Current session should be session2 (most recently created)
      expect(useChatHistoryStore.getState().currentSessionId).toBe(session2Id);
      
      // Delete session2
      store.deleteSession(session2Id);
      
      // Should switch to session1
      expect(useChatHistoryStore.getState().currentSessionId).toBe(session1Id);
    });

    it("should rename a session", () => {
      const store = useChatHistoryStore.getState();
      const sessionId = store.createSession();
      
      store.renameSession(sessionId, "My Study Session");

      const state = useChatHistoryStore.getState();
      expect(state.sessions[0].title).toBe("My Study Session");
    });

    it("should not allow empty session names", () => {
      const store = useChatHistoryStore.getState();
      const sessionId = store.createSession();
      
      store.renameSession(sessionId, "   ");

      const state = useChatHistoryStore.getState();
      expect(state.sessions[0].title).toBe("Untitled");
    });

    it("should switch to a different session", () => {
      const store = useChatHistoryStore.getState();
      const session1Id = store.createSession();
      const session2Id = store.createSession();
      
      // Current session should be session2
      expect(useChatHistoryStore.getState().currentSessionId).toBe(session2Id);
      
      store.switchSession(session1Id);
      
      expect(useChatHistoryStore.getState().currentSessionId).toBe(session1Id);
    });

    it("should close history when switching sessions", () => {
      const store = useChatHistoryStore.getState();
      const session1Id = store.createSession();
      store.createSession();
      
      store.setHistoryOpen(true);
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(true);
      
      store.switchSession(session1Id);
      
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(false);
    });

    it("should clear all sessions", () => {
      const store = useChatHistoryStore.getState();
      store.createSession();
      store.createSession();
      store.createSession();
      
      expect(useChatHistoryStore.getState().sessions).toHaveLength(3);
      
      store.clearAllSessions();
      
      expect(useChatHistoryStore.getState().sessions).toHaveLength(0);
      expect(useChatHistoryStore.getState().currentSessionId).toBeNull();
    });
  });

  describe("Message Management", () => {
    it("should update session messages", () => {
      const store = useChatHistoryStore.getState();
      store.createSession();
      
      const messages: ChatMessage[] = [
        {
          id: "msg1",
          role: "user",
          content: "Hello, what are the main topics?",
          createdAt: new Date(),
        },
        {
          id: "msg2",
          role: "assistant",
          content: "Based on your documents...",
          createdAt: new Date(),
        },
      ];
      
      store.updateSessionMessages(messages);

      const state = useChatHistoryStore.getState();
      expect(state.sessions[0].messages).toHaveLength(2);
      expect(state.sessions[0].messageCount).toBe(2);
    });

    it("should auto-generate title from first user message", () => {
      const store = useChatHistoryStore.getState();
      store.createSession();
      
      const messages: ChatMessage[] = [
        {
          id: "msg1",
          role: "user",
          content: "What are Newton's laws of motion?",
          createdAt: new Date(),
        },
      ];
      
      store.updateSessionMessages(messages);

      const state = useChatHistoryStore.getState();
      expect(state.sessions[0].title).toBe("What are Newton's laws of motion?");
    });

    it("should truncate long titles", () => {
      const store = useChatHistoryStore.getState();
      store.createSession();
      
      const longMessage = "This is a very long message that should be truncated because it exceeds the maximum character limit for session titles";
      const messages: ChatMessage[] = [
        {
          id: "msg1",
          role: "user",
          content: longMessage,
          createdAt: new Date(),
        },
      ];
      
      store.updateSessionMessages(messages);

      const state = useChatHistoryStore.getState();
      expect(state.sessions[0].title.length).toBeLessThanOrEqual(50);
      expect(state.sessions[0].title.endsWith("...")).toBe(true);
    });

    it("should extract document sources from messages", () => {
      const store = useChatHistoryStore.getState();
      store.createSession();
      
      const messages: ChatMessage[] = [
        {
          id: "msg1",
          role: "assistant",
          content: "Based on your documents...",
          sources: [
            { source: "physics.pdf", content: "Newton's laws..." },
            { source: "chemistry.pdf", content: "Chemical bonds..." },
          ],
          createdAt: new Date(),
        },
      ];
      
      store.updateSessionMessages(messages);

      const state = useChatHistoryStore.getState();
      expect(state.sessions[0].documentSources).toContain("physics.pdf");
      expect(state.sessions[0].documentSources).toContain("chemistry.pdf");
    });

    it("should create a session when updating messages without one", () => {
      const store = useChatHistoryStore.getState();
      
      // No session created yet
      expect(useChatHistoryStore.getState().currentSessionId).toBeNull();
      
      const messages: ChatMessage[] = [
        {
          id: "msg1",
          role: "user",
          content: "Hello!",
          createdAt: new Date(),
        },
      ];
      
      store.updateSessionMessages(messages);

      const state = useChatHistoryStore.getState();
      expect(state.sessions).toHaveLength(1);
      expect(state.currentSessionId).not.toBeNull();
    });
  });

  describe("UI State", () => {
    it("should toggle history open state", () => {
      const store = useChatHistoryStore.getState();
      
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(false);
      
      store.toggleHistory();
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(true);
      
      store.toggleHistory();
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(false);
    });

    it("should set history open state directly", () => {
      const store = useChatHistoryStore.getState();
      
      store.setHistoryOpen(true);
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(true);
      
      store.setHistoryOpen(false);
      expect(useChatHistoryStore.getState().isHistoryOpen).toBe(false);
    });
  });
});
