"use client";

import { useCallback, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useChatHistoryStore,
  useSortedSessions,
} from "@/lib/chat-history-store";
import type { ChatSession } from "@/lib/types";
import {
  CheckIcon,
  FileTextIcon,
  HistoryIcon,
  Loader2Icon,
  MessageSquareIcon,
  MoreVerticalIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

interface HistorySidebarProps {
  onSessionChange?: (messages: ChatSession["messages"]) => void;
}

/**
 * Chat History Sidebar Component
 * 
 * A slide-in sidebar that displays chat history with:
 * - List of all chat sessions
 * - Create new session
 * - Delete/rename sessions
 * - Switch between sessions
 */
export default function HistorySidebar({ onSessionChange }: HistorySidebarProps) {
  const {
    currentSessionId,
    isHistoryOpen,
    setHistoryOpen,
    createSession,
    deleteSession,
    renameSession,
    switchSession,
    clearAllSessions,
  } = useChatHistoryStore();
  
  const sessions = useSortedSessions();
  
  // Local state for editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  // Handle creating new session
  const handleNewSession = useCallback(() => {
    createSession();
    onSessionChange?.([]);
  }, [createSession, onSessionChange]);

  // Handle switching session
  const handleSwitchSession = useCallback((session: ChatSession) => {
    switchSession(session.id);
    onSessionChange?.(session.messages);
  }, [switchSession, onSessionChange]);

  // Start editing a session title
  const startEditing = (session: ChatSession) => {
    setEditingId(session.id);
    setEditingTitle(session.title);
  };

  // Save edited title
  const saveEditing = () => {
    if (editingId && editingTitle.trim()) {
      renameSession(editingId, editingTitle);
    }
    setEditingId(null);
    setEditingTitle("");
  };

  // Cancel editing
  const cancelEditing = () => {
    setEditingId(null);
    setEditingTitle("");
  };

  // Handle delete confirmation
  const handleDelete = (sessionId: string) => {
    deleteSession(sessionId);
    setDeleteConfirmId(null);
    // If we deleted the current session, notify parent
    if (sessionId === currentSessionId) {
      onSessionChange?.([]);
    }
  };

  // Handle clear all
  const handleClearAll = () => {
    clearAllSessions();
    setClearConfirmOpen(false);
    onSessionChange?.([]);
  };

  // Format relative time
  const formatRelativeTime = (date: Date): string => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  };

  // Close sidebar when clicking outside (on overlay)
  const handleOverlayClick = () => {
    setHistoryOpen(false);
  };

  if (!isHistoryOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300"
        onClick={handleOverlayClick}
        aria-hidden="true"
      />
      
      {/* Sidebar */}
      <aside
        className="fixed left-0 top-0 z-50 flex h-full w-80 flex-col border-r bg-background shadow-xl transition-transform duration-300 ease-in-out lg:w-96"
        role="dialog"
        aria-modal="true"
        aria-label="Chat history"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <HistoryIcon className="h-5 w-5" />
            <h2 className="font-semibold">Chat History</h2>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleNewSession}
              className="h-8 w-8"
              aria-label="New chat"
            >
              <PlusIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setHistoryOpen(false)}
              className="h-8 w-8"
              aria-label="Close history"
            >
              <XIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Session List */}
        <ScrollArea className="flex-1">
          {sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              <MessageSquareIcon className="h-12 w-12 text-muted-foreground/50" />
              <div>
                <p className="font-medium text-muted-foreground">
                  No chat history yet
                </p>
                <p className="text-sm text-muted-foreground/70">
                  Start a conversation to see it here
                </p>
              </div>
              <Button onClick={handleNewSession} className="mt-2 gap-2">
                <PlusIcon className="h-4 w-4" />
                Start Chatting
              </Button>
            </div>
          ) : (
            <div className="divide-y">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  className={`group relative px-4 py-3 transition-colors hover:bg-muted/50 ${
                    session.id === currentSessionId ? "bg-muted/70" : ""
                  }`}
                >
                  {editingId === session.id ? (
                    // Editing mode
                    <div className="flex items-center gap-2">
                      <Input
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEditing();
                          if (e.key === "Escape") cancelEditing();
                        }}
                        className="h-8 text-sm"
                        autoFocus
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={saveEditing}
                        className="h-8 w-8 shrink-0"
                      >
                        <CheckIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={cancelEditing}
                        className="h-8 w-8 shrink-0"
                      >
                        <XIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    // Display mode
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => handleSwitchSession(session)}
                        className="min-w-0 flex-1 text-left"
                      >
                        {/* Session indicator */}
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              session.id === currentSessionId
                                ? "bg-primary"
                                : "bg-muted-foreground/30"
                            }`}
                          />
                          <span className="truncate font-medium text-sm">
                            {session.title}
                          </span>
                        </div>
                        
                        {/* Preview of first message */}
                        {session.messages.length > 0 && (
                          <p className="mt-1 truncate pl-4 text-xs text-muted-foreground">
                            {session.messages[0]?.content.slice(0, 60)}
                            {(session.messages[0]?.content.length ?? 0) > 60 ? "..." : ""}
                          </p>
                        )}
                        
                        {/* Metadata */}
                        <div className="mt-1.5 flex items-center gap-3 pl-4 text-xs text-muted-foreground/70">
                          <span>{formatRelativeTime(session.updatedAt)}</span>
                          <span className="flex items-center gap-1">
                            <MessageSquareIcon className="h-3 w-3" />
                            {session.messageCount}
                          </span>
                          {session.documentSources.length > 0 && (
                            <span className="flex items-center gap-1">
                              <FileTextIcon className="h-3 w-3" />
                              {session.documentSources.length}
                            </span>
                          )}
                        </div>
                      </button>
                      
                      {/* Actions menu */}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                          >
                            <MoreVerticalIcon className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => startEditing(session)}
                            className="gap-2"
                          >
                            <PencilIcon className="h-4 w-4" />
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setDeleteConfirmId(session.id)}
                            className="gap-2 text-destructive focus:text-destructive"
                          >
                            <Trash2Icon className="h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </ScrollArea>

        {/* Footer */}
        {sessions.length > 0 && (
          <div className="border-t p-3">
            <Button
              variant="ghost"
              onClick={() => setClearConfirmOpen(true)}
              className="w-full gap-2 text-muted-foreground hover:text-destructive"
            >
              <Trash2Icon className="h-4 w-4" />
              Clear All History
            </Button>
          </div>
        )}
      </aside>

      {/* Delete confirmation dialog */}
      <AlertDialog open={!!deleteConfirmId} onOpenChange={() => setDeleteConfirmId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Chat</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this chat? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteConfirmId && handleDelete(deleteConfirmId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Clear all confirmation dialog */}
      <AlertDialog open={clearConfirmOpen} onOpenChange={setClearConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear All History</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete all {sessions.length} chat sessions. 
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearAll}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
