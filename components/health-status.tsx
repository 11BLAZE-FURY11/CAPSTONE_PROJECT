"use client";

import { Badge } from "@/components/ui/badge";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";
import type { CollectionStats, HealthResponse } from "@/lib/types";
import {
  ActivityIcon,
  AlertCircleIcon,
  CheckCircle2Icon,
  DatabaseIcon,
  KeyIcon,
  ServerIcon,
} from "lucide-react";

interface HealthStatusProps {
  health: HealthResponse | null;
  stats: CollectionStats | null;
}

export default function HealthStatus({ health, stats }: HealthStatusProps) {
  if (!health) {
    return (
      <Badge variant="outline" className="gap-1.5 text-muted-foreground">
        <ActivityIcon className="h-3 w-3 animate-pulse" />
        Connecting...
      </Badge>
    );
  }

  const isHealthy = health.status === "healthy";

  return (
    <HoverCard>
      <HoverCardTrigger asChild>
        <Badge
          variant={isHealthy ? "default" : "destructive"}
          className="cursor-pointer gap-1.5"
        >
          {isHealthy ? (
            <CheckCircle2Icon className="h-3 w-3" />
          ) : (
            <AlertCircleIcon className="h-3 w-3" />
          )}
          {isHealthy ? "Connected" : "Degraded"}
        </Badge>
      </HoverCardTrigger>
      <HoverCardContent align="end" className="w-80">
        <div className="space-y-4">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold">System Status</h4>
            <div className="grid gap-2 text-sm">
              {/* Ollama Status */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <ServerIcon className="h-4 w-4" />
                  Ollama Embeddings
                </div>
                <StatusIndicator connected={health.ollama_connected} />
              </div>

              {/* Google API Key */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <KeyIcon className="h-4 w-4" />
                  Gemini API Key
                </div>
                <StatusIndicator connected={health.google_api_key_set} />
              </div>

              {/* Documents */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <DatabaseIcon className="h-4 w-4" />
                  Document Chunks
                </div>
                <span className="font-medium">
                  {health.collection_document_count.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Collection Stats */}
          {stats && (
            <div className="space-y-2 border-t pt-3">
              <h4 className="text-sm font-semibold">Collection Info</h4>
              <div className="grid gap-1.5 text-xs text-muted-foreground">
                <div className="flex justify-between">
                  <span>Collection</span>
                  <span className="font-mono">{stats.collection_name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Embeddings</span>
                  <span className="font-mono">{stats.embedding_model}</span>
                </div>
                <div className="flex justify-between">
                  <span>LLM</span>
                  <span className="font-mono">{stats.llm_model}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </HoverCardContent>
    </HoverCard>
  );
}

function StatusIndicator({ connected }: { connected: boolean }) {
  return (
    <div className="flex items-center gap-1.5">
      <div
        className={`h-2 w-2 rounded-full ${
          connected ? "bg-green-500" : "bg-red-500"
        }`}
      />
      <span className={connected ? "text-green-600" : "text-red-600"}>
        {connected ? "Connected" : "Not Connected"}
      </span>
    </div>
  );
}
