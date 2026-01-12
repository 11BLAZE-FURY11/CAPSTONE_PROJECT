/**
 * TypeScript types for the RAG Pipeline Backend API
 * Based on FastAPI Pydantic models from fast_api_rag.py
 */

// =============================================================================
// Request Types
// =============================================================================

export interface QueryRequest {
  question: string;
}

// =============================================================================
// Response Types
// =============================================================================

export interface QueryResponse {
  answer: string;
}

export interface DocumentSource {
  source: string;
  content: string;
}

export interface QueryWithSourcesResponse {
  answer: string;
  sources: DocumentSource[];
}

export interface SearchResult {
  source: string;
  content: string;
  score: number;
  metadata: Record<string, unknown>;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
}

export interface CollectionStats {
  collection_name: string;
  document_count: number;
  persist_directory: string;
  embedding_model: string;
  llm_model: string;
  ollama_url: string;
}

export interface LoadDocumentResponse {
  message: string;
  chunks_added: number;
  file_name: string;
}

export interface HealthResponse {
  status: "healthy" | "degraded";
  ollama_connected: boolean;
  google_api_key_set: boolean;
  collection_document_count: number;
}

export interface DeleteResponse {
  message: string;
  deleted_count: number;
}

export interface SourcesResponse {
  sources: string[];
  count: number;
}

export interface APIInfo {
  name: string;
  version: string;
  docs: string;
  health: string;
}

// =============================================================================
// Chat Message Types (for frontend state)
// =============================================================================

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: DocumentSource[];
  isStreaming?: boolean;
  createdAt: Date;
}

// =============================================================================
// Chat Session Types (for history management)
// =============================================================================

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: Date;
  updatedAt: Date;
  documentSources: string[]; // List of document sources referenced
  messageCount: number;
}

// Serializable version for localStorage
export interface SerializableChatSession {
  id: string;
  title: string;
  messages: SerializableChatMessage[];
  createdAt: string;
  updatedAt: string;
  documentSources: string[];
  messageCount: number;
}

export interface SerializableChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: DocumentSource[];
  isStreaming?: boolean;
  createdAt: string;
}

// =============================================================================
// API Configuration
// =============================================================================

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// =============================================================================
// API Endpoints
// =============================================================================

export const API_ENDPOINTS = {
  // General
  root: "/",
  health: "/health",
  stats: "/stats",

  // RAG
  query: "/query",
  queryWithSources: "/query/sources",
  queryStream: "/query/stream",
  queryStreamVerbose: "/query/stream/verbose",
  search: "/search",

  // Documents
  uploadDocument: "/documents/upload",
  loadUrl: "/documents/load-url",
  listSources: "/documents/sources",
  deleteSource: "/documents/source",
  deleteAll: "/documents/all",
} as const;
