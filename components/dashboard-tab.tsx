"use client";

import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { useStudyStore } from "@/lib/study-store";
import type { SourcesResponse } from "@/lib/types";
import {
  BookOpenIcon,
  CalendarIcon,
  FileTextIcon,
  FlameIcon,
  MessageSquareIcon,
  ScrollTextIcon,
  SearchIcon,
  TargetIcon,
  TrendingUpIcon,
} from "lucide-react";

interface DashboardTabProps {
  sources: SourcesResponse | null;
}

/**
 * Dashboard Tab Component
 * 
 * Displays study progress and statistics including:
 * - Quick stats (documents, quiz scores, cards, streaks)
 * - Weekly study time chart
 * - Document coverage
 * - Recent activity
 */
export default function DashboardTab({ sources }: DashboardTabProps) {
  const {
    decks,
    quizzes,
    dailyStats,
    currentStreak,
    longestStreak,
    getTodayStats,
    getWeeklyStats,
    getMasteredCardsCount,
    getAverageQuizScore,
  } = useStudyStore();

  const todayStats = getTodayStats();
  const weeklyStats = getWeeklyStats();
  const masteredCards = getMasteredCardsCount();
  const avgQuizScore = getAverageQuizScore();

  // Calculate total cards
  const totalCards = useMemo(() => {
    return decks.reduce((sum, deck) => sum + deck.cards.length, 0);
  }, [decks]);

  // Calculate weekly study time
  const weeklyStudyTime = useMemo(() => {
    return weeklyStats.reduce((sum, day) => sum + day.studyTime, 0);
  }, [weeklyStats]);

  // Get max study time for chart scaling
  const maxStudyTime = useMemo(() => {
    return Math.max(...weeklyStats.map((day) => day.studyTime), 60);
  }, [weeklyStats]);

  // Format study time
  const formatStudyTime = (minutes: number) => {
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  };

  // Get day name
  const getDayName = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString("en-US", { weekday: "short" });
  };

  // Recent activity items
  const recentActivity = useMemo(() => {
    const activities: { icon: React.ReactNode; text: string; time: string; timestamp: Date }[] = [];

    // Add quiz completions
    quizzes
      .filter((q) => q.completedAt)
      .forEach((quiz) => {
        activities.push({
          icon: <TargetIcon className="h-4 w-4 text-blue-500" />,
          text: `Completed ${quiz.title} • Score: ${quiz.score}%`,
          time: formatRelativeTime(quiz.completedAt!),
          timestamp: new Date(quiz.completedAt!),
        });
      });

    // Add flashcard deck creations
    decks.forEach((deck) => {
      activities.push({
        icon: <BookOpenIcon className="h-4 w-4 text-purple-500" />,
        text: `Created deck "${deck.name}" • ${deck.cards.length} cards`,
        time: formatRelativeTime(deck.createdAt),
        timestamp: new Date(deck.createdAt),
      });
    });

    // Sort by timestamp (most recent first) and return top 5
    return activities
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, 5)
      .map(({ icon, text, time }) => ({ icon, text, time }));
  }, [quizzes, decks]);

  // Format relative time
  function formatRelativeTime(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - new Date(date).getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;

    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  }

  return (
    <ScrollArea className="h-full">
      <div className="mx-auto max-w-5xl p-4 space-y-6">
        {/* Welcome Banner */}
        <Card className="bg-gradient-to-r from-primary/10 to-primary/5">
          <CardContent className="py-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold">Welcome back! 👋</h2>
                <p className="text-muted-foreground mt-1">
                  You&apos;ve studied for {formatStudyTime(weeklyStudyTime)} this week
                </p>
              </div>
              {currentStreak > 0 && (
                <div className="flex items-center gap-2 bg-orange-500/10 px-4 py-2 rounded-lg">
                  <FlameIcon className="h-6 w-6 text-orange-500" />
                  <div>
                    <p className="text-2xl font-bold">{currentStreak}</p>
                    <p className="text-xs text-muted-foreground">Day Streak</p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Quick Stats */}
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-500/10">
                  <FileTextIcon className="h-5 w-5 text-blue-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{sources?.count ?? 0}</p>
                  <p className="text-xs text-muted-foreground">Documents</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-green-500/10">
                  <TargetIcon className="h-5 w-5 text-green-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{avgQuizScore}%</p>
                  <p className="text-xs text-muted-foreground">Avg Quiz Score</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-500/10">
                  <BookOpenIcon className="h-5 w-5 text-purple-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{masteredCards}</p>
                  <p className="text-xs text-muted-foreground">Cards Mastered</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500/10">
                  <FlameIcon className="h-5 w-5 text-orange-500" />
                </div>
                <div>
                  <p className="text-2xl font-bold">{currentStreak}</p>
                  <p className="text-xs text-muted-foreground">Day Streak</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Study Time Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUpIcon className="h-5 w-5" />
              Study Time This Week
            </CardTitle>
            <CardDescription>
              Total: {formatStudyTime(weeklyStudyTime)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between gap-2 h-40">
              {weeklyStats.map((day, index) => {
                const height = day.studyTime > 0 
                  ? Math.max((day.studyTime / maxStudyTime) * 100, 10) 
                  : 5;
                const isToday = index === weeklyStats.length - 1;

                return (
                  <div key={day.date} className="flex flex-col items-center flex-1">
                    <div className="relative w-full flex flex-col items-center">
                      {day.studyTime > 0 && (
                        <span className="text-xs text-muted-foreground mb-1">
                          {day.studyTime}m
                        </span>
                      )}
                      <div
                        className={`w-full max-w-[40px] rounded-t-md transition-all ${
                          isToday
                            ? "bg-primary"
                            : day.studyTime > 0
                              ? "bg-primary/60"
                              : "bg-muted"
                        }`}
                        style={{ height: `${height}%`, minHeight: "8px" }}
                      />
                    </div>
                    <span
                      className={`text-xs mt-2 ${
                        isToday ? "font-medium text-primary" : "text-muted-foreground"
                      }`}
                    >
                      {getDayName(day.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Two Column Layout */}
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Flashcard Decks Progress */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpenIcon className="h-5 w-5" />
                Flashcard Progress
              </CardTitle>
              <CardDescription>
                {totalCards} cards across {decks.length} decks
              </CardDescription>
            </CardHeader>
            <CardContent>
              {decks.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No flashcard decks yet
                </p>
              ) : (
                <div className="space-y-4">
                  {decks.slice(0, 5).map((deck) => {
                    const mastered = deck.cards.filter((c) => c.interval >= 21).length;
                    const progress = deck.cards.length > 0 
                      ? Math.round((mastered / deck.cards.length) * 100) 
                      : 0;

                    return (
                      <div key={deck.id} className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="truncate font-medium">{deck.name}</span>
                          <span className="text-muted-foreground">
                            {progress}% mastered
                          </span>
                        </div>
                        <Progress value={progress} className="h-2" />
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Activity */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarIcon className="h-5 w-5" />
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {recentActivity.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No recent activity
                </p>
              ) : (
                <div className="space-y-3">
                  {recentActivity.map((activity, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <div className="mt-0.5">{activity.icon}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm truncate">{activity.text}</p>
                        <p className="text-xs text-muted-foreground">{activity.time}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Today's Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Today&apos;s Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 grid-cols-2 sm:grid-cols-4">
              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                <BookOpenIcon className="h-5 w-5 text-purple-500" />
                <div>
                  <p className="text-lg font-semibold">{todayStats.flashcardsReviewed}</p>
                  <p className="text-xs text-muted-foreground">Cards Reviewed</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                <ScrollTextIcon className="h-5 w-5 text-blue-500" />
                <div>
                  <p className="text-lg font-semibold">{todayStats.quizzesTaken}</p>
                  <p className="text-xs text-muted-foreground">Quizzes Taken</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                <MessageSquareIcon className="h-5 w-5 text-green-500" />
                <div>
                  <p className="text-lg font-semibold">{todayStats.chatMessages}</p>
                  <p className="text-xs text-muted-foreground">Chat Messages</p>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                <SearchIcon className="h-5 w-5 text-orange-500" />
                <div>
                  <p className="text-lg font-semibold">{todayStats.searchQueries}</p>
                  <p className="text-xs text-muted-foreground">Searches</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Streak Info */}
        {longestStreak > 0 && (
          <Card className="bg-orange-500/5 border-orange-500/20">
            <CardContent className="py-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <FlameIcon className="h-8 w-8 text-orange-500" />
                  <div>
                    <p className="font-semibold">Keep the momentum going!</p>
                    <p className="text-sm text-muted-foreground">
                      Your longest streak: {longestStreak} days
                    </p>
                  </div>
                </div>
                {currentStreak > 0 && currentStreak >= longestStreak && (
                  <span className="text-sm bg-orange-500 text-white px-2 py-1 rounded-full">
                    🎉 Personal Best!
                  </span>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </ScrollArea>
  );
}
