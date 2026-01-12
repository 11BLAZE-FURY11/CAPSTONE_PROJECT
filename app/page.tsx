"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  FolderOpenIcon,
  GraduationCapIcon,
  HistoryIcon,
} from "lucide-react";
import type { ChatMessage, HealthResponse, CollectionStats, SourcesResponse } from "@/lib/types";
import HealthStatus from "@/components/health-status";
import DocumentManager from "@/components/document-manager";
import { ThemeToggle } from "@/components/theme-toggle";
import HistorySidebar from "@/components/history-sidebar";
import { NavigationTabs, type TabType } from "@/components/navigation-tabs";
import ChatTab from "@/components/chat-tab";
import SearchTab from "@/components/search-tab";
import FlashcardsTab from "@/components/flashcards-tab";
import QuizTab from "@/components/quiz-tab";
import DashboardTab from "@/components/dashboard-tab";
import { useChatHistoryStore } from "@/lib/chat-history-store";

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [stats, setStats] = useState<CollectionStats | null>(null);
  const [sources, setSources] = useState<SourcesResponse | null>(null);
  const [showDocuments, setShowDocuments] = useState(false);
  const [activeTab, setActiveTab] = useState<TabType>("chat");
  const [searchQuestion, setSearchQuestion] = useState<string | undefined>(undefined);

  // Chat history store
  const {
    currentSessionId,
    toggleHistory,
    createSession,
    sessions,
  } = useChatHistoryStore();

  // Initialize session on first load
  useEffect(() => {
    if (sessions.length === 0) {
      createSession();
    } else if (currentSessionId) {
      const currentSession = sessions.find((s) => s.id === currentSessionId);
      if (currentSession) {
        setMessages(currentSession.messages);
      }
    }
  }, []); // Only run on mount

  // Handle session change from sidebar
  const handleSessionChange = useCallback((newMessages: ChatMessage[]) => {
    setMessages(newMessages);
    setActiveTab("chat"); // Switch to chat when loading a session
  }, []);

  // Fetch health status, stats, and sources
  const fetchSystemInfo = useCallback(async () => {
    try {
      const [healthRes, statsRes, sourcesRes] = await Promise.all([
        fetch("/api/health").then((r) => r.json()),
        fetch("/api/stats").then((r) => r.json()).catch(() => null),
        fetch("/api/documents/sources").then((r) => r.json()).catch(() => null),
      ]);
      setHealth(healthRes);
      if (statsRes && !statsRes.error) setStats(statsRes);
      if (sourcesRes && !sourcesRes.error) setSources(sourcesRes);
    } catch (error) {
      console.error("Failed to fetch system info:", error);
    }
  }, []);

  useEffect(() => {
    fetchSystemInfo();
    const interval = setInterval(fetchSystemInfo, 30000);
    return () => {
      clearInterval(interval);
    };
  }, [fetchSystemInfo]);

  // Handle "Ask about this" from search tab
  const handleAskAboutSearch = (text: string, source: string) => {
    const question = `Explain this passage from ${source.split("/").pop()}: "${text.slice(0, 200)}${text.length > 200 ? "..." : ""}"`;
    setSearchQuestion(question);
    setActiveTab("chat");
  };

  // Clear the search question after it's been used
  const clearSearchQuestion = () => {
    setSearchQuestion(undefined);
  };

  // Render active tab content
  const renderTabContent = () => {
    switch (activeTab) {
      case "chat":
        return (
          <ChatTab
            health={health}
            stats={stats}
            messages={messages}
            setMessages={setMessages}
            initialQuestion={searchQuestion}
            onClearInitialQuestion={clearSearchQuestion}
          />
        );
      case "search":
        return <SearchTab onAskAbout={handleAskAboutSearch} />;
      case "flashcards":
        return <FlashcardsTab sources={sources} />;
      case "quiz":
        return <QuizTab sources={sources} />;
      case "dashboard":
        return <DashboardTab sources={sources} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* History Sidebar */}
      <HistorySidebar onSessionChange={handleSessionChange} />

      {/* Header */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleHistory}
            className="h-9 w-9"
            aria-label="Open chat history"
          >
            <HistoryIcon className="h-5 w-5" />
          </Button>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
            <GraduationCapIcon className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Study Assistant</h1>
            <p className="text-xs text-muted-foreground hidden sm:block">
              RAG-powered learning companion
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <HealthStatus health={health} stats={stats} />
          <ThemeToggle />
          <Button
            onClick={() => setShowDocuments(!showDocuments)}
            variant={showDocuments ? "default" : "outline"}
            className="gap-2"
          >
            <FolderOpenIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Documents</span>
            {sources?.count ? (
              <span className="rounded-full bg-primary/20 px-2 py-0.5 text-xs font-medium">
                {sources.count}
              </span>
            ) : null}
          </Button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <NavigationTabs activeTab={activeTab} onTabChange={setActiveTab} />

      <div className="flex flex-1 overflow-hidden">
        {/* Main Content Area */}
        <main className="relative flex flex-1 flex-col overflow-hidden pb-16 md:pb-0">
          {renderTabContent()}
        </main>

        {/* Document Manager Sidebar */}
        {showDocuments && (
          <aside className="w-80 shrink-0 border-l bg-muted/30 lg:w-96">
            <DocumentManager
              onClose={() => setShowDocuments(false)}
              onRefresh={fetchSystemInfo}
              sources={sources}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
