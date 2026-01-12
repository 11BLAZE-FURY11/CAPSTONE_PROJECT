"""
FastAPI RAG API Server

This module provides a REST API for the RAG (Retrieval-Augmented Generation) pipeline.
It exposes endpoints for:
- Querying the RAG system with questions
- Streaming responses via Server-Sent Events (SSE)
- Uploading and managing documents
- Retrieving collection statistics

Usage:
    uvicorn fast_api_rag:app --reload --host 0.0.0.0 --port 8000

Prerequisites:
    - Ollama running locally: `ollama serve`
    - Embedding model pulled: `ollama pull mxbai-embed-large`
    - GOOGLE_API_KEY environment variable set
"""

import os
import tempfile
import shutil
from pathlib import Path
from typing import AsyncGenerator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from dotenv import load_dotenv

# Import the RAG pipeline from main.py
from main import RAGPipeline, check_ollama_connection, CHROMA_PERSIST_DIR, COLLECTION_NAME

# Load environment variables
load_dotenv()


# =============================================================================
# Pydantic Models for Request/Response
# =============================================================================

class QueryRequest(BaseModel):
    """Request model for querying the RAG system."""
    question: str = Field(..., min_length=1, description="The question to ask the RAG system")


class QueryResponse(BaseModel):
    """Response model for RAG queries."""
    answer: str = Field(..., description="The generated answer from the RAG system")
    

class QueryWithSourcesResponse(BaseModel):
    """Response model for RAG queries with source documents."""
    answer: str = Field(..., description="The generated answer from the RAG system")
    sources: list[dict] = Field(default=[], description="List of source documents used for the answer")


class DocumentSource(BaseModel):
    """Model representing a document source."""
    source: str = Field(..., description="The source file path or URL")
    content: str = Field(..., description="Preview of the document content")


class SearchResult(BaseModel):
    """Model for similarity search results."""
    source: str = Field(..., description="The source file path")
    content: str = Field(..., description="The document content")
    score: float = Field(..., description="Similarity score (lower is more similar)")
    metadata: dict = Field(default={}, description="Additional metadata")


class SearchResponse(BaseModel):
    """Response model for similarity search."""
    query: str = Field(..., description="The search query")
    results: list[SearchResult] = Field(default=[], description="List of search results")


class CollectionStats(BaseModel):
    """Model for collection statistics."""
    collection_name: str
    document_count: int
    persist_directory: str
    embedding_model: str
    llm_model: str
    ollama_url: str


class LoadDocumentResponse(BaseModel):
    """Response model for document loading."""
    message: str
    chunks_added: int
    file_name: str


class HealthResponse(BaseModel):
    """Response model for health check."""
    status: str
    ollama_connected: bool
    google_api_key_set: bool
    collection_document_count: int


class DeleteResponse(BaseModel):
    """Response model for delete operations."""
    message: str
    deleted_count: int


class SourcesResponse(BaseModel):
    """Response model for listing sources."""
    sources: list[str]
    count: int


class FlashcardRequest(BaseModel):
    """Request model for generating flashcards."""
    source: str | None = Field(default=None, description="Source document to generate flashcards from (None for all)")
    count: int = Field(default=10, ge=1, le=50, description="Number of flashcards to generate")
    difficulty: str = Field(default="medium", description="Difficulty level: easy, medium, or hard")


class Flashcard(BaseModel):
    """Model for a single flashcard."""
    id: str = Field(..., description="Unique identifier for the flashcard")
    question: str = Field(..., description="The question (front of card)")
    answer: str = Field(..., description="The answer (back of card)")
    source: str = Field(default="", description="Source document for this flashcard")


class FlashcardResponse(BaseModel):
    """Response model for flashcard generation."""
    flashcards: list[Flashcard]
    count: int
    source: str | None


class QuizRequest(BaseModel):
    """Request model for generating a quiz."""
    source: str | None = Field(default=None, description="Source document to generate quiz from (None for all)")
    question_count: int = Field(default=10, ge=1, le=30, description="Number of questions to generate")
    question_types: list[str] = Field(
        default=["multiple_choice", "true_false"],
        description="Types of questions: multiple_choice, true_false, fill_blank"
    )
    time_limit: int | None = Field(default=None, description="Time limit in seconds (None for no limit)")


class QuizQuestion(BaseModel):
    """Model for a single quiz question."""
    id: str = Field(..., description="Unique identifier for the question")
    type: str = Field(..., description="Question type: multiple_choice, true_false, or fill_blank")
    question: str = Field(..., description="The question text")
    options: list[str] | None = Field(default=None, description="Answer options for multiple choice")
    correct_answer: str = Field(..., description="The correct answer")
    explanation: str = Field(default="", description="Explanation for the answer")
    source: str = Field(default="", description="Source document for this question")


class QuizResponse(BaseModel):
    """Response model for quiz generation."""
    id: str = Field(..., description="Unique identifier for the quiz")
    title: str = Field(..., description="Quiz title")
    questions: list[QuizQuestion]
    question_count: int
    time_limit: int | None
    source: str | None


# =============================================================================
# Global RAG Pipeline Instance
# =============================================================================

rag_pipeline: RAGPipeline | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan handler.
    Initializes the RAG pipeline on startup.
    """
    global rag_pipeline
    
    print("🚀 Starting FastAPI RAG Server...")
    
    # Check Ollama connection
    if not check_ollama_connection():
        print("⚠️  Warning: Ollama server is not running!")
        print("   Start Ollama with: ollama serve")
        print("   Then pull the model: ollama pull mxbai-embed-large")
    else:
        print("✅ Ollama server is running")
    
    # Check for Google API key
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        print("⚠️  Warning: GOOGLE_API_KEY environment variable not set!")
    else:
        print("✅ Google API key found")
    
    # Initialize RAG pipeline if prerequisites are met
    if check_ollama_connection() and api_key:
        try:
            rag_pipeline = RAGPipeline()
            stats = rag_pipeline.get_collection_stats()
            print(f"✅ RAG Pipeline initialized")
            print(f"   📊 Documents in collection: {stats['document_count']}")
        except Exception as e:
            print(f"❌ Failed to initialize RAG pipeline: {e}")
            rag_pipeline = None
    else:
        print("⚠️  RAG Pipeline not initialized - check prerequisites")
    
    yield
    
    # Cleanup on shutdown
    print("👋 Shutting down FastAPI RAG Server...")


# =============================================================================
# FastAPI Application
# =============================================================================

app = FastAPI(
    title="RAG API",
    description="""
    A REST API for Retrieval-Augmented Generation (RAG) using:
    - **Docling** for document processing (PDF, DOCX, HTML, etc.)
    - **ChromaDB** for vector storage
    - **Ollama** for local embeddings (mxbai-embed-large)
    - **Google Gemini** for LLM response generation
    
    ## Features
    - Query documents with natural language questions
    - Stream responses in real-time via SSE
    - Upload and manage documents
    - Search for similar content
    """,
    version="1.0.0",
    lifespan=lifespan,
)

# Configure CORS for web application access
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",      # Next.js default dev port
        "http://localhost:3001",      # Alternative Next.js port
        "http://localhost:5173",      # Vite default port
        "http://localhost:8080",      # Common dev port
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_rag_pipeline() -> RAGPipeline:
    """Get the RAG pipeline instance, raising an error if not initialized."""
    if rag_pipeline is None:
        raise HTTPException(
            status_code=503,
            detail="RAG Pipeline not initialized. Check that Ollama is running and GOOGLE_API_KEY is set."
        )
    return rag_pipeline


# =============================================================================
# API Endpoints
# =============================================================================

@app.get("/", tags=["General"])
async def root():
    """Root endpoint with API information."""
    return {
        "name": "RAG API",
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health", response_model=HealthResponse, tags=["General"])
async def health_check():
    """
    Check the health status of the API and its dependencies.
    
    Returns information about:
    - Overall status
    - Ollama connection
    - Google API key configuration
    - Number of documents in the collection
    """
    ollama_connected = check_ollama_connection()
    api_key_set = bool(os.getenv("GOOGLE_API_KEY"))
    
    doc_count = 0
    if rag_pipeline:
        try:
            stats = rag_pipeline.get_collection_stats()
            doc_count = stats["document_count"]
        except Exception:
            pass
    
    status = "healthy" if (ollama_connected and api_key_set and rag_pipeline) else "degraded"
    
    return HealthResponse(
        status=status,
        ollama_connected=ollama_connected,
        google_api_key_set=api_key_set,
        collection_document_count=doc_count,
    )


@app.post("/query", response_model=QueryResponse, tags=["RAG"])
async def query(request: QueryRequest):
    """
    Query the RAG system with a question.
    
    This endpoint retrieves relevant documents and generates an answer
    using the Gemini LLM.
    
    - **question**: The question to ask about your documents
    """
    rag = get_rag_pipeline()
    
    try:
        answer = rag.query(request.question)
        return QueryResponse(answer=answer)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing query: {str(e)}")


@app.post("/query/sources", response_model=QueryWithSourcesResponse, tags=["RAG"])
async def query_with_sources(request: QueryRequest):
    """
    Query the RAG system and return the answer with source documents.
    
    This endpoint is useful when you want to show users where the
    information came from.
    
    - **question**: The question to ask about your documents
    """
    rag = get_rag_pipeline()
    
    try:
        result = rag.query_with_sources(request.question)
        return QueryWithSourcesResponse(
            answer=result["answer"],
            sources=result["sources"],
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing query: {str(e)}")


@app.post("/query/stream", tags=["RAG"])
async def query_stream(request: QueryRequest):
    """
    Stream the RAG response using Server-Sent Events (SSE).
    
    This endpoint streams the response token by token, providing
    a better user experience for longer responses.
    
    - **question**: The question to ask about your documents
    
    Returns a text/event-stream response that can be consumed by
    EventSource in the browser or similar SSE clients.
    """
    import json
    rag = get_rag_pipeline()
    
    if not request.question or not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")
    
    def generate_stream():
        """Generate SSE stream from RAG response (sync generator)."""
        try:
            # First, get the sources for the question
            docs = rag.similarity_search(request.question)
            sources = [
                {
                    "source": doc.metadata.get("source", "Unknown"),
                    "content": doc.page_content[:300] + "..." if len(doc.page_content) > 300 else doc.page_content,
                }
                for doc in docs
            ]
            
            # Send sources first
            yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"
            
            # Stream the response chunks
            for chunk in rag.stream_query(request.question):
                # Send each chunk as JSON with type indicator
                yield f"data: {json.dumps({'type': 'chunk', 'content': chunk})}\n\n"
            
            # Send completion signal
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
    
    return StreamingResponse(
        generate_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/query/stream/verbose", tags=["RAG"])
async def query_stream_verbose(request: QueryRequest):
    """
    Stream the RAG response with verbose output showing retrieved chunks.
    
    This endpoint first shows which document chunks were retrieved,
    then streams the LLM response. Useful for debugging and transparency.
    
    - **question**: The question to ask about your documents
    """
    rag = get_rag_pipeline()
    
    if not request.question or not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")
    
    async def generate_verbose_stream() -> AsyncGenerator[str, None]:
        """Generate SSE stream from verbose RAG response."""
        try:
            for chunk in rag.query_verbose(request.question):
                yield f"data: {chunk}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: [ERROR] {str(e)}\n\n"
    
    return StreamingResponse(
        generate_verbose_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/search", response_model=SearchResponse, tags=["RAG"])
async def similarity_search(
    query: str = Query(..., min_length=1, description="Search query"),
    k: int = Query(default=5, ge=1, le=20, description="Number of results to return"),
):
    """
    Perform a similarity search without generating an LLM response.
    
    This endpoint returns the most similar document chunks based on
    the query, along with their similarity scores.
    
    - **query**: The search query
    - **k**: Number of results to return (1-20, default 5)
    """
    rag = get_rag_pipeline()
    
    try:
        results = rag.similarity_search_with_score(query, k=k)
        
        search_results = []
        for doc, score in results:
            search_results.append(SearchResult(
                source=doc.metadata.get("source", "Unknown"),
                content=doc.page_content,
                score=score,
                metadata={
                    key: val for key, val in doc.metadata.items() 
                    if key != "source"
                },
            ))
        
        return SearchResponse(query=query, results=search_results)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error performing search: {str(e)}")


@app.post("/documents/upload", response_model=LoadDocumentResponse, tags=["Documents"])
async def upload_document(
    file: UploadFile = File(..., description="Document file to upload (PDF, DOCX, etc.)"),
    use_chunking: bool = Query(default=True, description="Use intelligent chunking for the document"),
):
    """
    Upload a document to the RAG system.
    
    Supported formats:
    - PDF (with advanced layout understanding)
    - DOCX, PPTX, XLSX
    - HTML, Markdown
    - Images (with OCR)
    
    - **file**: The document file to upload
    - **use_chunking**: Whether to use intelligent chunking (default: True)
    """
    rag = get_rag_pipeline()
    
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")
    
    # Create a temporary file to store the upload
    suffix = Path(file.filename).suffix
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp_file:
        try:
            # Copy uploaded file to temp location
            shutil.copyfileobj(file.file, tmp_file)
            tmp_path = tmp_file.name
        finally:
            file.file.close()
    
    try:
        # Load the document into the RAG system
        chunks_added = rag.load_documents([tmp_path], use_chunking=use_chunking)
        
        return LoadDocumentResponse(
            message=f"Successfully loaded {file.filename}",
            chunks_added=chunks_added,
            file_name=file.filename,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error loading document: {str(e)}")
    finally:
        # Clean up temp file
        try:
            os.unlink(tmp_path)
        except Exception:
            pass


@app.post("/documents/load-url", response_model=LoadDocumentResponse, tags=["Documents"])
async def load_url(
    url: str = Query(..., description="URL of the document or webpage to load"),
    use_chunking: bool = Query(default=True, description="Use intelligent chunking"),
):
    """
    Load a document from a URL.
    
    Docling can process web pages and documents from URLs.
    
    - **url**: The URL to load
    - **use_chunking**: Whether to use intelligent chunking (default: True)
    """
    rag = get_rag_pipeline()
    
    try:
        chunks_added = rag.load_documents([url], use_chunking=use_chunking)
        
        return LoadDocumentResponse(
            message=f"Successfully loaded URL",
            chunks_added=chunks_added,
            file_name=url,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error loading URL: {str(e)}")


@app.get("/documents/sources", response_model=SourcesResponse, tags=["Documents"])
async def list_sources():
    """
    List all document sources in the collection.
    
    Returns a list of all unique source file paths or URLs
    that have been loaded into the RAG system.
    """
    rag = get_rag_pipeline()
    
    try:
        sources = rag.list_sources()
        return SourcesResponse(sources=sources, count=len(sources))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error listing sources: {str(e)}")


@app.delete("/documents/source", response_model=DeleteResponse, tags=["Documents"])
async def delete_source(
    source: str = Query(..., description="The source file path or URL to delete"),
):
    """
    Delete all documents from a specific source.
    
    - **source**: The source file path or URL to delete
    """
    rag = get_rag_pipeline()
    
    try:
        deleted_count = rag.delete_by_source(source)
        return DeleteResponse(
            message=f"Deleted documents from source: {source}",
            deleted_count=deleted_count,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error deleting source: {str(e)}")


@app.delete("/documents/all", response_model=DeleteResponse, tags=["Documents"])
async def clear_all_documents():
    """
    Clear all documents from the collection.
    
    ⚠️ Warning: This will delete ALL documents from the vector store.
    """
    rag = get_rag_pipeline()
    
    try:
        deleted_count = rag.clear_collection()
        return DeleteResponse(
            message="Cleared all documents from collection",
            deleted_count=deleted_count,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error clearing collection: {str(e)}")


@app.get("/stats", response_model=CollectionStats, tags=["General"])
async def get_stats():
    """
    Get statistics about the current collection.
    
    Returns information about:
    - Collection name
    - Number of documents
    - Storage location
    - Models being used
    """
    rag = get_rag_pipeline()
    
    try:
        stats = rag.get_collection_stats()
        return CollectionStats(**stats)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error getting stats: {str(e)}")


# =============================================================================
# Flashcard & Quiz Generation Endpoints
# =============================================================================

@app.post("/flashcards/generate", response_model=FlashcardResponse, tags=["Study Tools"])
async def generate_flashcards(request: FlashcardRequest):
    """
    Generate flashcards from documents using AI.
    
    This endpoint uses the RAG system to generate question-answer pairs
    suitable for flashcard study.
    
    - **source**: Optional source document to focus on (None for all documents)
    - **count**: Number of flashcards to generate (1-50)
    - **difficulty**: Difficulty level (easy, medium, hard)
    """
    import json
    import uuid
    
    rag = get_rag_pipeline()
    
    try:
        # Get relevant content from documents
        if request.source:
            # Search within specific source
            search_query = f"key concepts and important information from {request.source}"
        else:
            search_query = "key concepts, definitions, important facts, and main topics"
        
        # Get more documents for better coverage
        docs = rag.similarity_search(search_query, k=min(request.count * 2, 20))
        
        if not docs:
            raise HTTPException(status_code=404, detail="No documents found to generate flashcards from")
        
        # Filter by source if specified
        if request.source:
            docs = [d for d in docs if request.source in d.metadata.get("source", "")]
        
        # Combine document content
        content = "\n\n".join([doc.page_content for doc in docs[:10]])
        
        # Create prompt for flashcard generation
        difficulty_instructions = {
            "easy": "Create simple, straightforward questions testing basic recall of facts and definitions.",
            "medium": "Create moderately challenging questions that test understanding and application of concepts.",
            "hard": "Create challenging questions that test deep understanding, analysis, and connections between concepts."
        }
        
        prompt = f"""Based on the following content, generate exactly {request.count} flashcards for studying.
        
{difficulty_instructions.get(request.difficulty, difficulty_instructions["medium"])}

Content:
{content}

Generate flashcards in the following JSON format:
{{
  "flashcards": [
    {{"question": "What is...?", "answer": "It is..."}},
    {{"question": "Define...", "answer": "..."}},
    ...
  ]
}}

Important:
- Generate exactly {request.count} flashcards
- Questions should be clear and concise
- Answers should be complete but not too long
- Cover different topics from the content
- Only return valid JSON, no other text"""

        # Use the RAG pipeline's LLM to generate flashcards
        response = rag.llm.invoke(prompt)
        response_text = response.content if hasattr(response, 'content') else str(response)
        
        # Parse the JSON response
        # Try to extract JSON from the response
        json_start = response_text.find('{')
        json_end = response_text.rfind('}') + 1
        if json_start != -1 and json_end > json_start:
            json_str = response_text[json_start:json_end]
            data = json.loads(json_str)
        else:
            raise ValueError("Could not parse flashcard response")
        
        # Convert to Flashcard models
        flashcards = []
        for i, fc in enumerate(data.get("flashcards", [])[:request.count]):
            flashcards.append(Flashcard(
                id=str(uuid.uuid4()),
                question=fc.get("question", ""),
                answer=fc.get("answer", ""),
                source=request.source or "All Documents"
            ))
        
        return FlashcardResponse(
            flashcards=flashcards,
            count=len(flashcards),
            source=request.source
        )
        
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Error parsing AI response: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating flashcards: {str(e)}")


@app.post("/quiz/generate", response_model=QuizResponse, tags=["Study Tools"])
async def generate_quiz(request: QuizRequest):
    """
    Generate a quiz from documents using AI.
    
    This endpoint uses the RAG system to generate quiz questions
    with various formats.
    
    - **source**: Optional source document to focus on (None for all documents)
    - **question_count**: Number of questions to generate (1-30)
    - **question_types**: Types of questions to include
    - **time_limit**: Optional time limit in seconds
    """
    import json
    import uuid
    
    rag = get_rag_pipeline()
    
    try:
        # Get relevant content from documents
        if request.source:
            search_query = f"key concepts and important information from {request.source}"
        else:
            search_query = "key concepts, definitions, important facts, formulas, and main topics"
        
        docs = rag.similarity_search(search_query, k=min(request.question_count * 2, 20))
        
        if not docs:
            raise HTTPException(status_code=404, detail="No documents found to generate quiz from")
        
        # Filter by source if specified
        if request.source:
            docs = [d for d in docs if request.source in d.metadata.get("source", "")]
        
        # Combine document content
        content = "\n\n".join([doc.page_content for doc in docs[:10]])
        
        # Build question type instructions
        type_instructions = []
        if "multiple_choice" in request.question_types:
            type_instructions.append('- Multiple choice: {"type": "multiple_choice", "question": "...", "options": ["A", "B", "C", "D"], "correct_answer": "B", "explanation": "..."}')
        if "true_false" in request.question_types:
            type_instructions.append('- True/False: {"type": "true_false", "question": "...", "options": ["True", "False"], "correct_answer": "True", "explanation": "..."}')
        if "fill_blank" in request.question_types:
            type_instructions.append('- Fill in blank: {"type": "fill_blank", "question": "The ___ is...", "options": null, "correct_answer": "answer", "explanation": "..."}')
        
        prompt = f"""Based on the following content, generate exactly {request.question_count} quiz questions for testing knowledge.

Content:
{content}

Generate a mix of the following question types:
{chr(10).join(type_instructions)}

Generate questions in the following JSON format:
{{
  "title": "Quiz Title based on content",
  "questions": [
    {{"type": "multiple_choice", "question": "...", "options": ["A", "B", "C", "D"], "correct_answer": "B", "explanation": "..."}},
    ...
  ]
}}

Important:
- Generate exactly {request.question_count} questions
- Mix different question types if multiple are requested
- Questions should test understanding, not just recall
- Explanations should help learners understand why the answer is correct
- For multiple choice, always provide 4 options
- Only return valid JSON, no other text"""

        # Use the RAG pipeline's LLM to generate quiz
        response = rag.llm.invoke(prompt)
        response_text = response.content if hasattr(response, 'content') else str(response)
        
        # Parse the JSON response
        json_start = response_text.find('{')
        json_end = response_text.rfind('}') + 1
        if json_start != -1 and json_end > json_start:
            json_str = response_text[json_start:json_end]
            data = json.loads(json_str)
        else:
            raise ValueError("Could not parse quiz response")
        
        # Convert to QuizQuestion models
        questions = []
        for i, q in enumerate(data.get("questions", [])[:request.question_count]):
            questions.append(QuizQuestion(
                id=str(uuid.uuid4()),
                type=q.get("type", "multiple_choice"),
                question=q.get("question", ""),
                options=q.get("options"),
                correct_answer=q.get("correct_answer", ""),
                explanation=q.get("explanation", ""),
                source=request.source or "All Documents"
            ))
        
        quiz_id = str(uuid.uuid4())
        
        return QuizResponse(
            id=quiz_id,
            title=data.get("title", "Generated Quiz"),
            questions=questions,
            question_count=len(questions),
            time_limit=request.time_limit,
            source=request.source
        )
        
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Error parsing AI response: {str(e)}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error generating quiz: {str(e)}")


# =============================================================================
# Run with uvicorn
# =============================================================================

if __name__ == "__main__":
    import uvicorn
    
    print("=" * 65)
    print("  FastAPI RAG Server")
    print("  Starting on http://localhost:8000")
    print("  API Docs: http://localhost:8000/docs")
    print("=" * 65)
    
    uvicorn.run(
        "fast_api_rag:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )
