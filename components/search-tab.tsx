"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useStudyStore } from "@/lib/study-store";
import type { SearchResult } from "@/lib/types";
import {
  CopyIcon,
  ExternalLinkIcon,
  FileTextIcon,
  Loader2Icon,
  MessageSquareIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";

interface SearchTabProps {
  onAskAbout?: (text: string, source: string) => void;
}

/**
 * Semantic Search Tab Component
 * 
 * Allows users to search within their uploaded documents
 * and view relevant passages with relevance scores.
 */
export default function SearchTab({ onAskAbout }: SearchTabProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTime, setSearchTime] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const { recentSearches, addRecentSearch, clearRecentSearches } = useStudyStore();

  const handleSearch = useCallback(async (searchQuery: string) => {
    const trimmedQuery = searchQuery.trim();
    if (!trimmedQuery || trimmedQuery.length < 3) return;
    
    setIsSearching(true);
    setError(null);
    setSearchTime(null);
    
    const startTime = performance.now();
    
    try {
      const params = new URLSearchParams({
        query: trimmedQuery,
        k: "10",
      });
      
      const response = await fetch(`/api/search?${params}`, {
        method: "POST",
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Search failed");
      }
      
      const data = await response.json();
      setResults(data.results || []);
      setSearchTime((performance.now() - startTime) / 1000);
      addRecentSearch(trimmedQuery);
    } catch (err) {
      console.error("Search error:", err);
      setError(err instanceof Error ? err.message : "Search failed");
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }, [addRecentSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSearch(query);
  };

  const handleRecentSearchClick = (search: string) => {
    setQuery(search);
    handleSearch(search);
  };

  const handleCopy = (content: string, id: string) => {
    navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAskAbout = (result: SearchResult) => {
    if (onAskAbout) {
      onAskAbout(result.content, result.source);
    }
  };

  const clearSearch = () => {
    setQuery("");
    setResults([]);
    setSearchTime(null);
    setError(null);
  };

  const getRelevanceColor = (score: number) => {
    // Lower score = more similar in ChromaDB
    if (score < 0.3) return "bg-green-500/20 text-green-600 dark:text-green-400";
    if (score < 0.5) return "bg-yellow-500/20 text-yellow-600 dark:text-yellow-400";
    return "bg-orange-500/20 text-orange-600 dark:text-orange-400";
  };

  const getRelevancePercentage = (score: number) => {
    // Convert distance to percentage (lower distance = higher relevance)
    return Math.max(0, Math.min(100, Math.round((1 - score) * 100)));
  };

  const getFileName = (source: string) => {
    const parts = source.split(/[/\\]/);
    return parts[parts.length - 1];
  };

  const highlightMatches = (text: string, searchTerms: string[]) => {
    if (!searchTerms.length) return text;
    
    const regex = new RegExp(`(${searchTerms.join("|")})`, "gi");
    const parts = text.split(regex);
    
    return parts.map((part, index) => {
      if (searchTerms.some((term) => part.toLowerCase() === term.toLowerCase())) {
        return (
          <mark key={index} className="bg-primary/30 text-foreground rounded px-0.5">
            {part}
          </mark>
        );
      }
      return part;
    });
  };

  const searchTerms = query.trim().split(/\s+/).filter((t) => t.length > 2);

  return (
    <div className="flex h-full flex-col">
      {/* Search Header */}
      <div className="border-b bg-background p-4">
        <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
          <div className="relative">
            <SearchIcon className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your documents..."
              className="pl-10 pr-10 h-12 text-base"
              disabled={isSearching}
            />
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <XIcon className="h-5 w-5" />
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-3xl p-4">
          {/* Loading State */}
          {isSearching && (
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Loader2Icon className="h-8 w-8 animate-spin text-primary" />
              <p className="text-muted-foreground">Searching documents...</p>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-center">
              <p className="text-destructive">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSearch(query)}
                className="mt-2"
              >
                Try Again
              </Button>
            </div>
          )}

          {/* Empty State */}
          {!isSearching && !error && results.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
                <SearchIcon className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">Search your documents</h3>
                <p className="text-sm text-muted-foreground max-w-sm">
                  Type a query to find relevant passages from your uploaded study materials
                </p>
              </div>

              {/* Recent Searches */}
              {recentSearches.length > 0 && (
                <div className="w-full max-w-sm pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-medium text-muted-foreground">
                      Recent Searches
                    </h4>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={clearRecentSearches}
                      className="h-7 text-xs"
                    >
                      Clear
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((search, index) => (
                      <button
                        key={index}
                        onClick={() => handleRecentSearchClick(search)}
                        className="rounded-full bg-muted px-3 py-1 text-sm hover:bg-muted/80 transition-colors"
                      >
                        {search}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Results */}
          {!isSearching && results.length > 0 && (
            <div className="space-y-4">
              {/* Results Header */}
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>
                  Found {results.length} relevant passage{results.length !== 1 ? "s" : ""}
                </span>
                {searchTime && (
                  <span className="flex items-center gap-1">
                    ⏱️ {searchTime.toFixed(2)}s
                  </span>
                )}
              </div>

              {/* Result Cards */}
              {results.map((result, index) => (
                <Card key={index} className="overflow-hidden">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileTextIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <CardTitle className="text-sm font-medium truncate">
                          {getFileName(result.source)}
                        </CardTitle>
                      </div>
                      <Badge
                        variant="outline"
                        className={getRelevanceColor(result.score)}
                      >
                        {getRelevancePercentage(result.score)}% match
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {/* Content Preview */}
                    <p className="text-sm leading-relaxed">
                      {highlightMatches(
                        result.content.length > 500
                          ? result.content.slice(0, 500) + "..."
                          : result.content,
                        searchTerms
                      )}
                    </p>

                    {/* Actions */}
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAskAbout(result)}
                        className="gap-1"
                      >
                        <MessageSquareIcon className="h-3 w-3" />
                        Ask about this
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleCopy(result.content, `${index}`)}
                        className="gap-1"
                      >
                        <CopyIcon className="h-3 w-3" />
                        {copiedId === `${index}` ? "Copied!" : "Copy"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
