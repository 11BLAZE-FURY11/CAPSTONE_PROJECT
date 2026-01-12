/**
 * API client for communicating with the RAG Pipeline Backend
 */

import {
  API_BASE_URL,
  API_ENDPOINTS,
  type CollectionStats,
  type DeleteResponse,
  type DocumentSource,
  type HealthResponse,
  type LoadDocumentResponse,
  type QueryResponse,
  type QueryWithSourcesResponse,
  type SearchResponse,
  type SourcesResponse,
} from "./types";

class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function fetchApi<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`;
  
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Unknown error" }));
    throw new ApiError(response.status, error.detail || "Request failed");
  }

  return response.json();
}

// =============================================================================
// Health & Stats
// =============================================================================

export async function getHealth(): Promise<HealthResponse> {
  return fetchApi<HealthResponse>(API_ENDPOINTS.health);
}

export async function getStats(): Promise<CollectionStats> {
  return fetchApi<CollectionStats>(API_ENDPOINTS.stats);
}

// =============================================================================
// RAG Queries
// =============================================================================

export async function query(question: string): Promise<QueryResponse> {
  return fetchApi<QueryResponse>(API_ENDPOINTS.query, {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

export async function queryWithSources(
  question: string
): Promise<QueryWithSourcesResponse> {
  return fetchApi<QueryWithSourcesResponse>(API_ENDPOINTS.queryWithSources, {
    method: "POST",
    body: JSON.stringify({ question }),
  });
}

export async function* streamQuery(
  question: string
): AsyncGenerator<{ type: string; content?: string; sources?: DocumentSource[]; message?: string }, void, unknown> {
  const url = `${API_BASE_URL}${API_ENDPOINTS.queryStream}`;
  
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "text/event-stream",
    },
    body: JSON.stringify({ question }),
  });

  if (!response.ok) {
    throw new ApiError(response.status, "Failed to start streaming");
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("No response body");
  }

  const decoder = new TextDecoder();
  let buffer = "";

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
            yield parsed;
            
            if (parsed.type === "done") {
              return;
            }
            if (parsed.type === "error") {
              throw new Error(parsed.message || "Stream error");
            }
          } catch (e) {
            if (e instanceof SyntaxError) {
              console.warn("Failed to parse SSE chunk:", data);
            } else {
              throw e;
            }
          }
        }
      }
    }
  }
}

export async function* streamQueryVerbose(
  question: string
): AsyncGenerator<{ type: string; content?: string; message?: string }, void, unknown> {
  const url = `${API_BASE_URL}${API_ENDPOINTS.queryStreamVerbose}`;
  
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "text/event-stream",
    },
    body: JSON.stringify({ question }),
  });

  if (!response.ok) {
    throw new ApiError(response.status, "Failed to start streaming");
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("No response body");
  }

  const decoder = new TextDecoder();
  let buffer = "";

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
            yield parsed;
            
            if (parsed.type === "done") {
              return;
            }
            if (parsed.type === "error") {
              throw new Error(parsed.message || "Stream error");
            }
          } catch (e) {
            if (e instanceof SyntaxError) {
              // For verbose mode, the backend sends plain text, so yield as content
              yield { type: "chunk", content: data };
            } else {
              throw e;
            }
          }
        }
      }
    }
  }
}

// =============================================================================
// Similarity Search
// =============================================================================

export async function similaritySearch(
  query: string,
  k: number = 5
): Promise<SearchResponse> {
  const params = new URLSearchParams({
    query,
    k: k.toString(),
  });
  
  return fetchApi<SearchResponse>(`${API_ENDPOINTS.search}?${params}`, {
    method: "POST",
  });
}

// =============================================================================
// Document Management
// =============================================================================

export async function uploadDocument(
  file: File,
  useChunking: boolean = true
): Promise<LoadDocumentResponse> {
  const formData = new FormData();
  formData.append("file", file);

  const params = new URLSearchParams({
    use_chunking: useChunking.toString(),
  });

  const url = `${API_BASE_URL}${API_ENDPOINTS.uploadDocument}?${params}`;
  
  const response = await fetch(url, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: "Upload failed" }));
    throw new ApiError(response.status, error.detail);
  }

  return response.json();
}

export async function loadUrl(
  url: string,
  useChunking: boolean = true
): Promise<LoadDocumentResponse> {
  const params = new URLSearchParams({
    url,
    use_chunking: useChunking.toString(),
  });

  return fetchApi<LoadDocumentResponse>(
    `${API_ENDPOINTS.loadUrl}?${params}`,
    { method: "POST" }
  );
}

export async function listSources(): Promise<SourcesResponse> {
  return fetchApi<SourcesResponse>(API_ENDPOINTS.listSources);
}

export async function deleteSource(source: string): Promise<DeleteResponse> {
  const params = new URLSearchParams({ source });
  
  return fetchApi<DeleteResponse>(
    `${API_ENDPOINTS.deleteSource}?${params}`,
    { method: "DELETE" }
  );
}

export async function deleteAllDocuments(): Promise<DeleteResponse> {
  return fetchApi<DeleteResponse>(API_ENDPOINTS.deleteAll, {
    method: "DELETE",
  });
}

// =============================================================================
// Flashcard Generation
// =============================================================================

export interface GenerateFlashcardsRequest {
  source?: string;
  count?: number;
  difficulty?: "easy" | "medium" | "hard";
}

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  source: string;
}

export interface FlashcardResponse {
  flashcards: Flashcard[];
  count: number;
  source: string | null;
}

export async function generateFlashcards(
  options: GenerateFlashcardsRequest = {}
): Promise<FlashcardResponse> {
  const response = await fetch("/api/flashcards/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source: options.source || null,
      count: options.count || 10,
      difficulty: options.difficulty || "medium",
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Failed to generate flashcards" }));
    throw new ApiError(response.status, error.error || error.detail);
  }

  return response.json();
}

// =============================================================================
// Quiz Generation
// =============================================================================

export interface GenerateQuizRequest {
  source?: string;
  questionCount?: number;
  questionTypes?: ("multiple_choice" | "true_false" | "fill_blank")[];
  timeLimit?: number;
}

export interface QuizQuestion {
  id: string;
  type: "multiple_choice" | "true_false" | "fill_blank";
  question: string;
  options: string[] | null;
  correct_answer: string;
  explanation: string;
  source: string;
}

export interface QuizResponse {
  id: string;
  title: string;
  questions: QuizQuestion[];
  question_count: number;
  time_limit: number | null;
  source: string | null;
}

export async function generateQuiz(
  options: GenerateQuizRequest = {}
): Promise<QuizResponse> {
  const response = await fetch("/api/quiz/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source: options.source || null,
      questionCount: options.questionCount || 10,
      questionTypes: options.questionTypes || ["multiple_choice", "true_false"],
      timeLimit: options.timeLimit || null,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Failed to generate quiz" }));
    throw new ApiError(response.status, error.error || error.detail);
  }

  return response.json();
}

export {ApiError};
