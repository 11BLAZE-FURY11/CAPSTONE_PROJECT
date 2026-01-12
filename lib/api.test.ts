/**
 * Tests for the API client
 * 
 * Tests the core functionality of:
 * - API error handling
 * - Health & Stats endpoints
 * - Document management
 * - Flashcard generation
 * - Quiz generation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  getHealth,
  getStats,
  uploadDocument,
  loadUrl,
  listSources,
  deleteSource,
  deleteAllDocuments,
  generateFlashcards,
  generateQuiz,
  similaritySearch,
  ApiError,
} from "./api";

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe("API Client", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  describe("ApiError", () => {
    it("should create an error with status code", () => {
      const error = new ApiError(404, "Not found");
      expect(error.status).toBe(404);
      expect(error.message).toBe("Not found");
      expect(error.name).toBe("ApiError");
    });
  });

  describe("Health & Stats", () => {
    it("should fetch health status", async () => {
      const mockResponse = {
        status: "healthy",
        chromadb_connected: true,
        ollama_connected: true,
        gemini_connected: true,
        documents_count: 10,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await getHealth();

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/health"),
        expect.any(Object)
      );
    });

    it("should fetch collection stats", async () => {
      const mockResponse = {
        total_documents: 100,
        unique_sources: 5,
        sources: [
          { source: "doc1.pdf", count: 20 },
          { source: "doc2.pdf", count: 80 },
        ],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await getStats();

      expect(result).toEqual(mockResponse);
    });

    it("should throw ApiError on failure", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ detail: "Server error" }),
      });

      await expect(getHealth()).rejects.toThrow(ApiError);
    });
  });

  describe("Document Management", () => {
    it("should list document sources", async () => {
      const mockResponse = {
        sources: ["physics.pdf", "chemistry.pdf", "biology.pdf"],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await listSources();

      expect(result.sources).toHaveLength(3);
      expect(result.sources).toContain("physics.pdf");
    });

    it("should upload a document", async () => {
      const mockResponse = {
        message: "Document loaded successfully",
        source: "test.pdf",
        chunks: 10,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const file = new File(["test content"], "test.pdf", { type: "application/pdf" });
      const result = await uploadDocument(file, true);

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("/documents/upload"),
        expect.objectContaining({
          method: "POST",
          body: expect.any(FormData),
        })
      );
    });

    it("should load a URL", async () => {
      const mockResponse = {
        message: "Document loaded successfully",
        source: "https://example.com",
        chunks: 5,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await loadUrl("https://example.com", true);

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("url=https"),
        expect.any(Object)
      );
    });

    it("should delete a source", async () => {
      const mockResponse = {
        message: "Document deleted",
        deleted_count: 10,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await deleteSource("test.pdf");

      expect(result).toEqual(mockResponse);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("source=test.pdf"),
        expect.objectContaining({ method: "DELETE" })
      );
    });

    it("should delete all documents", async () => {
      const mockResponse = {
        message: "All documents deleted",
        deleted_count: 100,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await deleteAllDocuments();

      expect(result).toEqual(mockResponse);
    });
  });

  describe("Similarity Search", () => {
    it("should perform similarity search", async () => {
      const mockResponse = {
        results: [
          { content: "Result 1", source: "doc1.pdf", score: 0.95 },
          { content: "Result 2", source: "doc2.pdf", score: 0.85 },
        ],
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await similaritySearch("quantum mechanics", 5);

      expect(result.results).toHaveLength(2);
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("query=quantum+mechanics"),
        expect.objectContaining({ method: "POST" })
      );
    });

    it("should use default k value", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ results: [] }),
      });

      await similaritySearch("test query");

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("k=5"),
        expect.any(Object)
      );
    });
  });

  describe("Flashcard Generation", () => {
    it("should generate flashcards with default options", async () => {
      const mockResponse = {
        flashcards: [
          { id: "1", question: "What is photosynthesis?", answer: "The process...", source: "biology.pdf" },
        ],
        count: 1,
        source: null,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await generateFlashcards();

      expect(result.flashcards).toHaveLength(1);
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/flashcards/generate",
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining('"count":10'),
        })
      );
    });

    it("should generate flashcards with custom options", async () => {
      const mockResponse = {
        flashcards: [],
        count: 0,
        source: "physics.pdf",
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      await generateFlashcards({
        source: "physics.pdf",
        count: 5,
        difficulty: "hard",
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "/api/flashcards/generate",
        expect.objectContaining({
          body: expect.stringMatching(/"source":"physics.pdf"/),
        })
      );
    });

    it("should throw error on flashcard generation failure", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: "Generation failed" }),
      });

      await expect(generateFlashcards()).rejects.toThrow(ApiError);
    });
  });

  describe("Quiz Generation", () => {
    it("should generate quiz with default options", async () => {
      const mockResponse = {
        id: "quiz1",
        title: "Study Quiz",
        questions: [
          {
            id: "q1",
            type: "multiple_choice",
            question: "What is the speed of light?",
            options: ["299792458 m/s", "300000000 m/s", "150000000 m/s", "100000000 m/s"],
            correct_answer: "299792458 m/s",
            explanation: "The speed of light in vacuum...",
            source: "physics.pdf",
          },
        ],
        question_count: 1,
        time_limit: null,
        source: null,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      const result = await generateQuiz();

      expect(result.questions).toHaveLength(1);
      expect(result.id).toBe("quiz1");
    });

    it("should generate quiz with custom options", async () => {
      const mockResponse = {
        id: "quiz2",
        title: "Custom Quiz",
        questions: [],
        question_count: 0,
        time_limit: 30,
        source: "biology.pdf",
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockResponse),
      });

      await generateQuiz({
        source: "biology.pdf",
        questionCount: 20,
        questionTypes: ["true_false"],
        timeLimit: 30,
      });

      expect(mockFetch).toHaveBeenCalledWith(
        "/api/quiz/generate",
        expect.objectContaining({
          body: expect.stringMatching(/"questionCount":20/),
        })
      );
    });

    it("should throw error on quiz generation failure", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: () => Promise.resolve({ error: "No documents found" }),
      });

      await expect(generateQuiz()).rejects.toThrow("No documents found");
    });
  });

  describe("Error Handling", () => {
    it("should handle network errors gracefully", async () => {
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      await expect(getHealth()).rejects.toThrow("Network error");
    });

    it("should handle malformed JSON responses", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.reject(new Error("Invalid JSON")),
      });

      await expect(getHealth()).rejects.toThrow(ApiError);
    });

    it("should extract error detail from response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 422,
        json: () => Promise.resolve({ detail: "Validation error: missing field" }),
      });

      try {
        await getHealth();
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        expect((e as ApiError).message).toBe("Validation error: missing field");
        expect((e as ApiError).status).toBe(422);
      }
    });
  });
});
