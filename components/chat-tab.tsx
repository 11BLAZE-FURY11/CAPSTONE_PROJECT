"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nanoid } from "nanoid";
import type { ChatStatus } from "ai";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
  Message,
  MessageContent,
  MessageResponse,
  MessageActions,
  MessageAction,
} from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputSubmit,
  PromptInputBody,
  PromptInputFooter,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Loader } from "@/components/ai-elements/loader";
import {
  Source,
  Sources,
  SourcesContent,
  SourcesTrigger,
} from "@/components/ai-elements/sources";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import type { DocumentSource, ChatMessage, HealthResponse, CollectionStats } from "@/lib/types";
import { useChatHistoryStore } from "@/lib/chat-history-store";
import { useStudyStore } from "@/lib/study-store";
import {
  BookOpenIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  RefreshCcwIcon,
  SparklesIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from "lucide-react";

interface ChatTabProps {
  health: HealthResponse | null;
  stats: CollectionStats | null;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  initialQuestion?: string;
  onClearInitialQuestion?: () => void;
}

/**
 * Chat Tab Component
 * 
 * The main chat interface for interacting with documents using RAG.
 */
export default function ChatTab({
  health,
  stats,
  messages,
  setMessages,
  initialQuestion,
  onClearInitialQuestion,
}: ChatTabProps) {
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<ChatStatus>("ready");
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [disliked, setDisliked] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const { updateSessionMessages } = useChatHistoryStore();
  const { updateDailyStats } = useStudyStore();

  // Handle initial question from search
  useEffect(() => {
    if (initialQuestion) {
      setInput(initialQuestion);
      onClearInitialQuestion?.();
      // Focus the textarea
      setTimeout(() => {
        const textarea = document.querySelector('textarea[name="message"]') as HTMLTextAreaElement | null;
        textarea?.focus();
      }, 100);
    }
  }, [initialQuestion, onClearInitialQuestion]);

  // Sync messages to store when they change
  useEffect(() => {
    if (messages.length > 0) {
      const timeout = setTimeout(() => {
        updateSessionMessages(messages);
        // Update chat message count
        const userMessages = messages.filter(m => m.role === "user").length;
        if (userMessages > 0) {
          updateDailyStats({ chatMessages: 1 });
        }
      }, 500);
      return () => clearTimeout(timeout);
    }
  }, [messages, updateSessionMessages, updateDailyStats]);

  const handleSubmit = async (message: PromptInputMessage) => {
    const text = message.text?.trim();
    if (!text || status === "streaming") return;

    const userMessage: ChatMessage = {
      id: nanoid(),
      role: "user",
      content: text,
      createdAt: new Date(),
    };

    const assistantMessage: ChatMessage = {
      id: nanoid(),
      role: "assistant",
      content: "",
      isStreaming: true,
      createdAt: new Date(),
    };

    setMessages((prev) => [...prev, userMessage, assistantMessage]);
    setInput("");
    setStatus("streaming");

    abortControllerRef.current = new AbortController();

    try {
      const response = await fetch("/api/chat/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({ question: text }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = "";
      let messageSources: DocumentSource[] = [];
      let buffer = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";

          for (const part of parts) {
            const lines = part.split("\n");
            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const data = line.slice(6);
                if (!data) continue;

                try {
                  const parsed = JSON.parse(data);

                  if (parsed.type === "chunk" && parsed.content !== undefined) {
                    accumulatedContent += parsed.content;
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantMessage.id
                          ? { ...msg, content: accumulatedContent }
                          : msg
                      )
                    );
                  } else if (parsed.type === "sources" && parsed.sources) {
                    messageSources = parsed.sources;
                    setMessages((prev) =>
                      prev.map((msg) =>
                        msg.id === assistantMessage.id
                          ? { ...msg, sources: messageSources }
                          : msg
                      )
                    );
                  } else if (parsed.type === "done") {
                    break;
                  } else if (parsed.type === "error") {
                    throw new Error(parsed.message || "Stream error");
                  }
                } catch (parseError) {
                  console.warn("Failed to parse SSE data:", data, parseError);
                }
              }
            }
          }
        }
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessage.id
            ? {
                ...msg,
                content: accumulatedContent || "I couldn't generate a response. Please try again.",
                sources: messageSources.length > 0 ? messageSources : undefined,
                isStreaming: false,
              }
            : msg
        )
      );

      setStatus("ready");
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? { ...msg, content: "Request cancelled.", isStreaming: false }
              : msg
          )
        );
        setStatus("ready");
      } else {
        console.error("Chat error:", error);
        try {
          const sourcesResponse = await fetch("/api/chat/sources", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question: text }),
          });

          if (sourcesResponse.ok) {
            const data = await sourcesResponse.json();
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessage.id
                  ? {
                      ...msg,
                      content: data.answer,
                      sources: data.sources,
                      isStreaming: false,
                    }
                  : msg
              )
            );
            setStatus("ready");
            return;
          }
        } catch {
          // Fallback also failed
        }

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessage.id
              ? {
                  ...msg,
                  content: "Sorry, an error occurred. Please try again.",
                  isStreaming: false,
                }
              : msg
          )
        );
        setStatus("error");
        setTimeout(() => setStatus("ready"), 2000);
      }
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setInput(suggestion);
    const textarea = document.querySelector('textarea[name="message"]') as HTMLTextAreaElement | null;
    textarea?.focus();
  };

  const handleCopy = (content: string, messageId?: string) => {
    navigator.clipboard.writeText(content);
    if (messageId) {
      setCopiedId(messageId);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleRetry = async (messageId: string) => {
    const messageIndex = messages.findIndex((m) => m.id === messageId);
    if (messageIndex === -1) return;

    const userMessage = messages
      .slice(0, messageIndex)
      .reverse()
      .find((m) => m.role === "user");

    if (userMessage) {
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
      handleSubmit({ text: userMessage.content, files: [] });
    }
  };

  const handleLike = (messageId: string) => {
    setLiked((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
    setDisliked((prev) => ({ ...prev, [messageId]: false }));
  };

  const handleDislike = (messageId: string) => {
    setDisliked((prev) => ({ ...prev, [messageId]: !prev[messageId] }));
    setLiked((prev) => ({ ...prev, [messageId]: false }));
  };

  const suggestions = [
    "What are the main topics covered in my documents?",
    "Summarize the key concepts from my study materials",
    "Explain the most important points in simple terms",
    "Create a study guide based on my uploaded documents",
  ];

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      {/* Conversation */}
      <Conversation className="absolute inset-0 bottom-[140px]">
        <ConversationContent className="p-4">
          {messages.length === 0 ? (
            <ConversationEmptyState>
              <div className="flex flex-col items-center gap-6 py-12 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5">
                  <SparklesIcon className="h-8 w-8 text-primary" />
                </div>
                <div className="max-w-md space-y-2">
                  <h2 className="text-2xl font-semibold tracking-tight">
                    Welcome to Study Assistant
                  </h2>
                  <p className="text-muted-foreground">
                    Upload your study materials and ask questions. I&apos;ll
                    help you understand and learn from your documents using
                    AI-powered retrieval.
                  </p>
                </div>

                {/* Stats Preview */}
                {stats && (
                  <div className="flex flex-wrap justify-center gap-4 text-sm">
                    <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
                      <FileTextIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{stats.document_count}</span>
                      <span className="text-muted-foreground">chunks</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2">
                      <BookOpenIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{stats.document_count > 0 ? "Ready" : "0"}</span>
                      <span className="text-muted-foreground">to chat</span>
                    </div>
                  </div>
                )}

                {/* Suggestions */}
                <div className="w-full max-w-2xl pt-4">
                  <Suggestions>
                    {suggestions.map((suggestion, index) => (
                      <Suggestion
                        key={index}
                        onClick={() => handleSuggestionClick(suggestion)}
                        suggestion={suggestion}
                      />
                    ))}
                  </Suggestions>
                </div>
              </div>
            </ConversationEmptyState>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6" aria-live="polite" aria-atomic="false">
              {messages.map((message) => (
                <div key={message.id}>
                  {/* Sources */}
                  {message.role === "assistant" && message.sources && message.sources.length > 0 && (
                    <div className="mb-2">
                      <Sources>
                        <SourcesTrigger count={message.sources.length} />
                        <SourcesContent>
                          {message.sources.map((source, idx) => (
                            <Source key={idx} href="#" title={source.source} />
                          ))}
                        </SourcesContent>
                      </Sources>
                    </div>
                  )}

                  <Message from={message.role}>
                    <MessageContent>
                      {message.isStreaming && !message.content ? (
                        <Loader />
                      ) : (
                        <MessageResponse>{message.content}</MessageResponse>
                      )}
                    </MessageContent>

                    {/* Actions for assistant messages */}
                    {message.role === "assistant" && !message.isStreaming && (
                      <MessageActions>
                        <MessageAction
                          tooltip={copiedId === message.id ? "Copied!" : "Copy"}
                          onClick={() => handleCopy(message.content, message.id)}
                        >
                          {copiedId === message.id ? (
                            <CheckIcon className="h-3 w-3" />
                          ) : (
                            <CopyIcon className="h-3 w-3" />
                          )}
                        </MessageAction>
                        <MessageAction
                          tooltip="Retry"
                          onClick={() => handleRetry(message.id)}
                          disabled={status === "streaming"}
                        >
                          <RefreshCcwIcon
                            className={`h-3 w-3 ${status === "streaming" ? "animate-spin" : ""}`}
                          />
                        </MessageAction>
                        <MessageAction
                          tooltip="Like"
                          onClick={() => handleLike(message.id)}
                          variant={liked[message.id] ? "default" : "ghost"}
                        >
                          <ThumbsUpIcon className="h-3 w-3" />
                        </MessageAction>
                        <MessageAction
                          tooltip="Dislike"
                          onClick={() => handleDislike(message.id)}
                          variant={disliked[message.id] ? "default" : "ghost"}
                        >
                          <ThumbsDownIcon className="h-3 w-3" />
                        </MessageAction>
                      </MessageActions>
                    )}
                  </Message>
                </div>
              ))}
            </div>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      {/* Input Area */}
      <div className="absolute bottom-0 left-0 right-0 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto max-w-3xl px-4 py-4">
          <PromptInput onSubmit={handleSubmit}>
            <PromptInputBody>
              <PromptInputTextarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  health?.status === "healthy"
                    ? "Ask a question about your documents..."
                    : "Backend not connected. Please start the FastAPI server."
                }
                disabled={health?.status !== "healthy"}
                className="min-h-[44px]"
              />
            </PromptInputBody>
            <PromptInputFooter>
              <div className="flex-1" />
              <PromptInputSubmit
                status={status}
                disabled={!input.trim() || health?.status !== "healthy"}
              />
            </PromptInputFooter>
          </PromptInput>

          <p className="mt-2 text-center text-xs text-muted-foreground">
            Powered by{" "}
            <span className="font-medium">Docling + ChromaDB + Ollama + Gemini</span>
          </p>
        </div>
      </div>
    </div>
  );
}
