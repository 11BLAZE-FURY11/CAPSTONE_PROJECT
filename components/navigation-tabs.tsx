"use client";

import { cn } from "@/lib/utils";
import {
  BookOpenIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  SearchIcon,
  ScrollTextIcon,
} from "lucide-react";

export type TabType = "chat" | "search" | "flashcards" | "quiz" | "dashboard";

interface NavigationTabsProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
  {
    id: "chat",
    label: "Chat",
    icon: <MessageSquareIcon className="h-5 w-5" />,
  },
  {
    id: "search",
    label: "Search",
    icon: <SearchIcon className="h-5 w-5" />,
  },
  {
    id: "flashcards",
    label: "Cards",
    icon: <BookOpenIcon className="h-5 w-5" />,
  },
  {
    id: "quiz",
    label: "Quiz",
    icon: <ScrollTextIcon className="h-5 w-5" />,
  },
  {
    id: "dashboard",
    label: "Dashboard",
    icon: <LayoutDashboardIcon className="h-5 w-5" />,
  },
];

/**
 * Navigation Tabs Component
 * 
 * A tab-based navigation system for the Study Assistant app.
 * Displays as a horizontal tab bar on desktop and bottom navigation on mobile.
 */
export function NavigationTabs({ activeTab, onTabChange }: NavigationTabsProps) {
  return (
    <>
      {/* Desktop Navigation - Top tabs */}
      <nav className="hidden border-b bg-background md:block">
        <div className="mx-auto max-w-7xl px-4">
          <div className="flex">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => onTabChange(tab.id)}
                className={cn(
                  "flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition-colors",
                  activeTab === tab.id
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground"
                )}
                aria-current={activeTab === tab.id ? "page" : undefined}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Mobile Navigation - Bottom tabs */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background md:hidden">
        <div className="flex justify-around">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 px-2 py-3 text-xs font-medium transition-colors",
                activeTab === tab.id
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
              aria-current={activeTab === tab.id ? "page" : undefined}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
