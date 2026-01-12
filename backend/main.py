"""
RAG Pipeline using Docling, LangChain, ChromaDB, Ollama Embeddings, and Gemini.

This module provides a complete Retrieval-Augmented Generation (RAG) system that:
- Loads documents using Docling (supports PDF, DOCX, HTML, PPTX, etc.)
- Generates embeddings locally using Ollama (mxbai-embed-large)
- Stores embeddings in ChromaDB for persistent vector storage
- Uses Google Gemini as the LLM for response generation

Features:
- Local embeddings with Ollama (no API calls for embeddings)
- Intelligent document chunking with HybridChunker
- Persistent vector storage with ChromaDB
- MMR-based retrieval for diverse, relevant results
- Streaming support for LLM responses

Requirements:
- Ollama running locally with mxbai-embed-large model
- Google API key for Gemini LLM
"""

import os
from pathlib import Path
from typing import Iterator

from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser
from langchain_core.documents import Document

# Docling imports for document loading
from langchain_docling import DoclingLoader
from langchain_docling.loader import ExportType, BaseMetaExtractor, BaseChunk
from docling.chunking import HybridChunker
from docling.datamodel.document import DoclingDocument
from typing import Any

# Import tokenizer for HybridChunker - needed for proper token counting
try:
    from docling_core.transforms.chunker.tokenizer.huggingface import HuggingFaceTokenizer
    DOCLING_TOKENIZER_AVAILABLE = True
except ImportError:
    DOCLING_TOKENIZER_AVAILABLE = False


class ChromaDBMetaExtractor(BaseMetaExtractor):
    """
    Custom metadata extractor that produces ChromaDB-compatible metadata.
    
    ChromaDB only accepts simple types (str, int, float, bool, None) as metadata values.
    This extractor flattens the complex Docling metadata to simple types.
    """
    
    def extract_chunk_meta(self, file_path: str, chunk: BaseChunk) -> dict[str, Any]:
        """Extract flattened metadata for each chunk."""
        meta = {
            "source": file_path,
        }
        
        # Extract headings as a simple string (joined)
        if chunk.meta.headings:
            meta["headings"] = " > ".join(chunk.meta.headings)
        
        # Extract origin info if available
        if chunk.meta.origin:
            if hasattr(chunk.meta.origin, "filename") and chunk.meta.origin.filename:
                meta["filename"] = chunk.meta.origin.filename
            if hasattr(chunk.meta.origin, "mimetype") and chunk.meta.origin.mimetype:
                meta["mimetype"] = chunk.meta.origin.mimetype
        
        # Extract page number from first doc_item if available
        if chunk.meta.doc_items:
            first_item = chunk.meta.doc_items[0]
            if hasattr(first_item, "prov") and first_item.prov:
                first_prov = first_item.prov[0]
                if hasattr(first_prov, "page_no"):
                    meta["page_no"] = first_prov.page_no
            if hasattr(first_item, "label"):
                meta["label"] = str(first_item.label)
        
        return meta
    
    def extract_dl_doc_meta(self, file_path: str, dl_doc: DoclingDocument) -> dict[str, Any]:
        """Extract flattened metadata for full documents (markdown export)."""
        return {
            "source": file_path,
        }

# ChromaDB for vector storage
from langchain_chroma import Chroma

# Ollama for local embeddings
from langchain_ollama import OllamaEmbeddings

# Google Gemini for LLM
from langchain_google_genai import ChatGoogleGenerativeAI

# Load environment variables
load_dotenv()

# Fix for HuggingFace tokenizers parallelism warning
# https://github.com/huggingface/transformers/issues/5486
os.environ["TOKENIZERS_PARALLELISM"] = "false"

# =============================================================================
# Configuration
# =============================================================================

# ChromaDB settings
CHROMA_PERSIST_DIR = Path("./chroma_db")
COLLECTION_NAME = "study_documents"

# Ollama Embeddings settings (local)
OLLAMA_BASE_URL = "http://localhost:11434"
EMBEDDING_MODEL = "mxbai-embed-large"  # Local Ollama embedding model

# Gemini LLM settings
LLM_MODEL = "models/gemini-2.5-flash"  # Google Gemini for generation (full path format)

# RAG settings
TOP_K = 5  # Number of documents to retrieve
CHUNK_SIZE = 512  # Target chunk size in tokens


def check_ollama_connection(base_url: str = OLLAMA_BASE_URL) -> bool:
    """
    Check if Ollama server is running and accessible.
    
    Args:
        base_url: Ollama server URL.
        
    Returns:
        True if connected, False otherwise.
    """
    import urllib.request
    import urllib.error
    
    try:
        req = urllib.request.Request(f"{base_url}/api/tags")
        with urllib.request.urlopen(req, timeout=5) as response:
            return response.status == 200
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError):
        return False


class RAGPipeline:
    """
    A RAG (Retrieval-Augmented Generation) pipeline that:
    1. Loads documents using Docling (supports PDF, DOCX, HTML, PPTX, etc.)
    2. Generates embeddings locally using Ollama (mxbai-embed-large)
    3. Stores embeddings in ChromaDB locally
    4. Uses Google Gemini for LLM response generation
    
    Usage:
        rag = RAGPipeline()
        rag.load_documents(["path/to/doc.pdf"])
        response = rag.query("What is the main topic?")
        
    Prerequisites:
        - Ollama running locally: `ollama serve`
        - Embedding model pulled: `ollama pull mxbai-embed-large`
        - GOOGLE_API_KEY environment variable set
    """

    def __init__(
        self,
        google_api_key: str | None = None,
        ollama_base_url: str = OLLAMA_BASE_URL,
        embedding_model: str = EMBEDDING_MODEL,
        persist_directory: Path = CHROMA_PERSIST_DIR,
        collection_name: str = COLLECTION_NAME,
    ) -> None:
        """
        Initialize the RAG pipeline.

        Args:
            google_api_key: Google API key for Gemini LLM. 
                           If None, uses GOOGLE_API_KEY env var.
            ollama_base_url: URL for Ollama server (default: http://localhost:11434).
            embedding_model: Ollama model for embeddings (default: mxbai-embed-large).
            persist_directory: Directory to persist ChromaDB.
            collection_name: Name of the ChromaDB collection.
        
        Raises:
            ValueError: If Google API key is not provided or found in environment.
            ConnectionError: If Ollama server is not accessible.
        """
        # Validate Google API key
        self.api_key = google_api_key or os.getenv("GOOGLE_API_KEY")
        if not self.api_key:
            raise ValueError(
                "Google API key is required. Set GOOGLE_API_KEY environment variable "
                "or pass google_api_key parameter."
            )

        self.persist_directory = Path(persist_directory)
        self.collection_name = collection_name
        self.ollama_base_url = ollama_base_url
        self.embedding_model = embedding_model

        # Ensure persist directory exists
        self.persist_directory.mkdir(parents=True, exist_ok=True)

        # Validate Ollama connection before proceeding
        if not check_ollama_connection(ollama_base_url):
            raise ConnectionError(
                f"Cannot connect to Ollama server at {ollama_base_url}. "
                "Ensure Ollama is running: ollama serve"
            )

        # Initialize Ollama embeddings (local)
        self.embeddings = OllamaEmbeddings(
            model=embedding_model,
            base_url=ollama_base_url,
        )

        # Initialize Gemini LLM
        # Note: Gemini natively supports system messages since Gemini 1.5+
        # Temperature controls randomness (0.0 = deterministic, 1.0 = creative)
        # streaming=True enables token-by-token streaming for real-time output
        self.llm = ChatGoogleGenerativeAI(
            model=LLM_MODEL,
            google_api_key=self.api_key,
            temperature=0.3,
            streaming=True,
        )

        # Initialize or load vector store
        self.vectorstore = self._init_vectorstore()

        # Create RAG chain
        self.rag_chain = self._create_rag_chain()

    def _init_vectorstore(self) -> Chroma:
        """
        Initialize or load the ChromaDB vector store.
        
        Returns:
            Chroma vector store instance.
        """
        return Chroma(
            collection_name=self.collection_name,
            embedding_function=self.embeddings,
            persist_directory=str(self.persist_directory),
        )

    def _create_chunker(self) -> HybridChunker:
        """
        Create a HybridChunker with proper tokenizer configuration.
        
        Uses the HuggingFace tokenizer matching our embedding model for accurate
        token counting. This ensures chunks fit within embedding model limits.
        
        Returns:
            Configured HybridChunker instance.
        """
        if DOCLING_TOKENIZER_AVAILABLE:
            try:
                # Per latest docling-langchain docs, use from_pretrained for cleaner initialization
                # Use embedding model's tokenizer for accurate chunk sizing in RAG context
                tokenizer = HuggingFaceTokenizer.from_pretrained(
                    model_name="mixedbread-ai/mxbai-embed-large-v1",
                    max_tokens=CHUNK_SIZE,
                )
                # HybridChunker parameters per latest docs:
                # - tokenizer: controls token counting and max chunk size
                # - merge_peers: merge undersized chunks with same metadata (default True)
                return HybridChunker(
                    tokenizer=tokenizer,
                    merge_peers=True,
                )
            except Exception as e:
                print(f"⚠️  Could not load HuggingFace tokenizer: {e}")
                print("    Falling back to default HybridChunker settings.")
        
        # Fallback: Use HybridChunker with default settings
        return HybridChunker()

    def _create_rag_chain(self):
        """
        Create the RAG chain with retriever and LLM.
        
        The chain uses:
        - MMR (Maximum Marginal Relevance) for diverse document retrieval
        - A study-focused prompt template
        - Gemini LLM for response generation
        
        Returns:
            LangChain runnable chain for RAG queries.
        """
        # Create retriever from vector store with MMR for diversity
        retriever = self.vectorstore.as_retriever(
            search_type="mmr",
            search_kwargs={
                "k": TOP_K,
                "fetch_k": TOP_K * 2,  # Fetch more candidates for MMR
                "lambda_mult": 0.7,  # Balance between relevance and diversity
            },
        )

        # RAG prompt template - optimized for study assistance
        prompt = ChatPromptTemplate.from_template(
            """You are a knowledgeable study assistant helping students understand their study materials.

Your task is to read the provided context carefully and answer the question in your own words. 

IMPORTANT RULES:
1. SYNTHESIZE the information - do NOT copy or concatenate raw text fragments from the context
2. Write in complete, grammatically correct sentences with proper spacing
3. If you see incomplete sentences or fragments in the context, DO NOT include them verbatim - interpret the meaning and write properly
4. Organize your answer logically with clear structure
5. Use bullet points or numbered lists to break down complex topics
6. Explain concepts in a way that's easy to understand
7. If the context contains technical terms, briefly explain them
8. If the context doesn't fully answer the question, say what you can answer and what's missing
9. Do NOT include any source citations like [Source 1] - sources are shown separately
10. NEVER output garbled or concatenated text - always produce clean, readable prose

Context from documents:
{context}

Student's Question: {question}

Provide a clear, well-organized answer:"""
        )

        def format_docs(docs: list[Document]) -> str:
            """Format retrieved documents into a single context string."""
            if not docs:
                return "No relevant documents found."
            
            formatted_parts = []
            for i, doc in enumerate(docs, 1):
                source = doc.metadata.get("source", "Unknown")
                # Get filename from path if it's a file path
                if "/" in source or "\\" in source:
                    source = Path(source).name
                formatted_parts.append(
                    f"[Source {i}: {source}]\n{doc.page_content}"
                )
            return "\n\n---\n\n".join(formatted_parts)

        # Build the RAG chain using LCEL (LangChain Expression Language)
        rag_chain = (
            {"context": retriever | format_docs, "question": RunnablePassthrough()}
            | prompt
            | self.llm
            | StrOutputParser()
        )

        return rag_chain

    def query(self, question: str) -> str:
        """
        Query the RAG pipeline with a question.

        Args:
            question: The question to ask.

        Returns:
            The generated response based on retrieved context.
        
        Raises:
            ValueError: If question is empty.
        """
        if not question or not question.strip():
            raise ValueError("Question cannot be empty")
        return self.rag_chain.invoke(question)

    def query_with_sources(self, question: str) -> dict:
        """
        Query the RAG pipeline and return response with source documents.

        Args:
            question: The question to ask.

        Returns:
            Dictionary with 'answer' and 'sources' keys.
        
        Raises:
            ValueError: If question is empty.
        """
        if not question or not question.strip():
            raise ValueError("Question cannot be empty")
        
        # Get relevant documents
        docs = self.similarity_search(question)
        
        # Format context
        context = "\n\n---\n\n".join(
            f"[{doc.metadata.get('source', 'Unknown')}]\n{doc.page_content}"
            for doc in docs
        ) if docs else "No relevant documents found."
        
        # Create prompt and invoke
        prompt = ChatPromptTemplate.from_template(
            """You are a knowledgeable study assistant helping students understand their study materials.

Your task is to read the provided context carefully and answer the question in your own words.

IMPORTANT RULES:
1. SYNTHESIZE the information - do NOT copy or concatenate raw text fragments from the context
2. Write in complete, grammatically correct sentences with proper spacing
3. If you see incomplete sentences or fragments in the context, DO NOT include them verbatim - interpret the meaning and write properly
4. Organize your answer logically with clear structure
5. Use bullet points or numbered lists to break down complex topics
6. Explain concepts in a way that's easy to understand
7. If the context contains technical terms, briefly explain them
8. If the context doesn't fully answer the question, say what you can answer and what's missing
9. Do NOT include any source citations like [Source 1] - sources are shown separately in the UI
10. NEVER output garbled or concatenated text - always produce clean, readable prose

Context from documents:
{context}

Student's Question: {question}

Provide a clear, well-organized answer:"""
        )
        
        chain = prompt | self.llm | StrOutputParser()
        answer = chain.invoke({"context": context, "question": question})
        
        return {
            "answer": answer,
            "sources": [
                {
                    "source": doc.metadata.get("source", "Unknown"),
                    "content": doc.page_content[:500] + "..." if len(doc.page_content) > 500 else doc.page_content,
                }
                for doc in docs
            ],
        }

    def stream_query(self, question: str) -> Iterator[str]:
        """
        Stream the response from the RAG pipeline.

        Args:
            question: The question to ask.

        Yields:
            Chunks of the generated response.
        
        Raises:
            ValueError: If question is empty.
        """
        if not question or not question.strip():
            raise ValueError("Question cannot be empty")
        
        # Use the pre-built chain which handles retrieval + streaming
        for chunk in self.rag_chain.stream(question):
            # Each chunk from StrOutputParser is already a string
            if chunk:
                yield chunk

    def query_verbose(
        self, 
        question: str, 
        show_chunks: bool = True,
        show_scores: bool = True,
    ) -> Iterator[str]:
        """
        Query with verbose output showing retrieved chunks before generating.
        
        This method provides visibility into the retrieval process by:
        1. Showing which chunks were retrieved and their similarity scores
        2. Streaming the LLM response
        
        Args:
            question: The question to ask.
            show_chunks: Whether to display the retrieved chunk content.
            show_scores: Whether to display similarity scores.
            
        Yields:
            Status messages and response chunks.
        """
        if not question or not question.strip():
            raise ValueError("Question cannot be empty")
        
        # Step 1: Retrieve documents with scores
        yield "\n📚 Retrieving relevant chunks...\n"
        results = self.similarity_search_with_score(question, k=TOP_K)
        
        if not results:
            yield "⚠️  No relevant documents found.\n"
            return
        
        yield f"\n🔍 Found {len(results)} matching chunks:\n"
        yield "=" * 60 + "\n"
        
        # Step 2: Display retrieved chunks
        docs = []
        for i, (doc, score) in enumerate(results, 1):
            docs.append(doc)
            source = doc.metadata.get("source", "Unknown")
            if "/" in source or "\\" in source:
                source = Path(source).name
            
            # Get additional metadata
            page_no = doc.metadata.get("page_no", "?")
            headings = doc.metadata.get("headings", "")
            label = doc.metadata.get("label", "")
            
            yield f"\n📄 Chunk {i}/{len(results)}\n"
            if show_scores:
                yield f"   Score: {score:.4f} (lower = more similar)\n"
            yield f"   Source: {source}\n"
            if page_no != "?":
                yield f"   Page: {page_no}\n"
            if headings:
                yield f"   Section: {headings}\n"
            if label:
                yield f"   Type: {label}\n"
            
            if show_chunks:
                yield f"   ┌{'─' * 56}┐\n"
                # Show content with proper indentation
                content = doc.page_content
                # Truncate long chunks for display
                max_display_chars = 400
                if len(content) > max_display_chars:
                    content = content[:max_display_chars] + "...[truncated]"
                
                for line in content.split("\n"):
                    # Word wrap long lines
                    while len(line) > 54:
                        yield f"   │ {line[:54]} │\n"
                        line = line[54:]
                    yield f"   │ {line:<54} │\n"
                yield f"   └{'─' * 56}┘\n"
        
        yield "\n" + "=" * 60 + "\n"
        
        # Step 3: Format context and generate response
        yield "\n🤖 Generating response with Gemini...\n\n"
        yield "💡 Answer:\n"
        
        # Format context for LLM
        context = "\n\n---\n\n".join(
            f"[Source {i}: {Path(doc.metadata.get('source', 'Unknown')).name}]\n{doc.page_content}"
            for i, doc in enumerate(docs, 1)
        )
        
        # Create prompt and stream response
        prompt = ChatPromptTemplate.from_template(
            """You are a knowledgeable study assistant helping students understand their study materials.

Your task is to read the provided context carefully and answer the question in your own words.

IMPORTANT RULES:
1. SYNTHESIZE the information - do NOT copy or concatenate raw text fragments from the context
2. Write in complete, grammatically correct sentences with proper spacing
3. If you see incomplete sentences or fragments in the context, DO NOT include them verbatim - interpret the meaning and write properly
4. Organize your answer logically with clear structure
5. Use bullet points or numbered lists to break down complex topics
6. Explain concepts in a way that's easy to understand
7. If the context contains technical terms, briefly explain them
8. If the context doesn't fully answer the question, say what you can answer and what's missing
9. Do NOT include any source citations like [Source 1] - sources are shown separately
10. NEVER output garbled or concatenated text - always produce clean, readable prose

Context from documents:
{context}

Student's Question: {question}

Provide a clear, well-organized answer:"""
        )
        
        chain = prompt | self.llm | StrOutputParser()
        
        for chunk in chain.stream({"context": context, "question": question}):
            yield chunk
        
        yield "\n"

    def load_documents(
        self,
        file_paths: list[str],
        use_chunking: bool = True,
    ) -> int:
        """
        Load documents into the vector store using Docling.

        Docling supports many formats including:
        - PDF (with advanced layout understanding)
        - DOCX, PPTX, XLSX
        - HTML, Markdown
        - Images (with OCR)
        - URLs (web pages)

        Args:
            file_paths: List of file paths or URLs to load.
            use_chunking: Whether to use HybridChunker for intelligent chunking.
                         Set to False for full document export as markdown.

        Returns:
            Number of document chunks added to the vector store.
        
        Raises:
            ValueError: If file_paths is empty.
            Exception: If document loading fails.
        """
        if not file_paths:
            raise ValueError("file_paths cannot be empty")
        
        print(f"📄 Loading {len(file_paths)} document(s)...")

        try:
            # Configure DoclingLoader based on chunking preference
            # Use custom metadata extractor for ChromaDB compatibility
            # ChromaDB only accepts simple types (str, int, float, bool, None)
            meta_extractor = ChromaDBMetaExtractor()
            
            if use_chunking:
                # Use HybridChunker for intelligent, semantic-aware chunking
                # This creates smaller, more focused chunks for better retrieval
                chunker = self._create_chunker()
                loader = DoclingLoader(
                    file_path=file_paths,
                    export_type=ExportType.DOC_CHUNKS,
                    chunker=chunker,
                    meta_extractor=meta_extractor,
                )
            else:
                # Export as markdown (single document per file)
                # Useful for smaller documents or when full context is needed
                loader = DoclingLoader(
                    file_path=file_paths,
                    export_type=ExportType.MARKDOWN,
                    md_export_kwargs={
                        "image_placeholder": "[IMAGE]",
                    },
                    meta_extractor=meta_extractor,
                )

            # Load and process documents
            docs = loader.load()
            print(f"✅ Loaded {len(docs)} chunks from documents.")

            if not docs:
                print("⚠️  No documents were loaded.")
                return 0

            # Add documents to vector store (embeddings generated via Ollama)
            print(f"🔄 Generating embeddings with {self.embedding_model}...")
            self.vectorstore.add_documents(docs)
            print(f"💾 Added {len(docs)} chunks to vector store.")

            return len(docs)
            
        except Exception as e:
            print(f"❌ Error loading documents: {e}")
            raise

    def load_documents_lazy(
        self,
        file_paths: list[str],
        batch_size: int = 10,
    ) -> int:
        """
        Load documents lazily for memory-efficient processing of large document sets.

        Args:
            file_paths: List of file paths or URLs to load.
            batch_size: Number of documents to process at a time.

        Returns:
            Total number of document chunks added.
        """
        if not file_paths:
            raise ValueError("file_paths cannot be empty")
        
        print(f"📄 Lazy loading {len(file_paths)} document(s) in batches of {batch_size}...")
        
        chunker = self._create_chunker()
        meta_extractor = ChromaDBMetaExtractor()
        loader = DoclingLoader(
            file_path=file_paths,
            export_type=ExportType.DOC_CHUNKS,
            chunker=chunker,
            meta_extractor=meta_extractor,
        )
        
        total_chunks = 0
        batch = []
        
        for doc in loader.lazy_load():
            batch.append(doc)
            if len(batch) >= batch_size:
                self.vectorstore.add_documents(batch)
                total_chunks += len(batch)
                print(f"  ✅ Processed {total_chunks} chunks...")
                batch = []
        
        # Add remaining documents
        if batch:
            self.vectorstore.add_documents(batch)
            total_chunks += len(batch)
        
        print(f"💾 Total: {total_chunks} chunks added to vector store.")
        return total_chunks

    def similarity_search(
        self, 
        query: str, 
        k: int = TOP_K,
        filter_dict: dict | None = None,
    ) -> list[Document]:
        """
        Perform a similarity search without generating a response.

        Useful for debugging, previewing results, or building custom pipelines.

        Args:
            query: The search query string.
            k: Number of results to return (default: TOP_K).
            filter_dict: Optional metadata filter (e.g., {"source": "doc.pdf"}).

        Returns:
            List of relevant Document objects with content and metadata.
        """
        if filter_dict:
            return self.vectorstore.similarity_search(query, k=k, filter=filter_dict)
        return self.vectorstore.similarity_search(query, k=k)

    def similarity_search_with_score(
        self, 
        query: str, 
        k: int = TOP_K,
    ) -> list[tuple[Document, float]]:
        """
        Perform a similarity search and return documents with relevance scores.

        Args:
            query: The search query string.
            k: Number of results to return.

        Returns:
            List of (Document, score) tuples. Lower scores indicate higher similarity
            (for cosine distance). Score interpretation depends on the distance metric.
        """
        return self.vectorstore.similarity_search_with_score(query, k=k)

    def get_collection_stats(self) -> dict:
        """
        Get statistics about the current collection.
        
        Returns:
            Dictionary containing:
            - collection_name: Name of the ChromaDB collection
            - document_count: Number of documents in the collection
            - persist_directory: Path to ChromaDB storage
            - embedding_model: Ollama model used for embeddings
            - llm_model: Gemini model used for generation
        """
        try:
            result = self.vectorstore.get()
            count = len(result.get("ids", []))
        except Exception:
            count = 0
            
        return {
            "collection_name": self.collection_name,
            "document_count": count,
            "persist_directory": str(self.persist_directory),
            "embedding_model": f"{self.embedding_model} (Ollama)",
            "llm_model": LLM_MODEL,
            "ollama_url": self.ollama_base_url,
        }

    def clear_collection(self) -> int:
        """
        Clear all documents from the collection.
        
        Returns:
            Number of documents deleted.
        """
        try:
            result = self.vectorstore.get()
            ids = result.get("ids", [])
            
            if ids:
                self.vectorstore.delete(ids=ids)
                print(f"🗑️  Deleted {len(ids)} documents from collection.")
                return len(ids)
            else:
                print("ℹ️  Collection is already empty.")
                return 0
        except Exception as e:
            print(f"❌ Error clearing collection: {e}")
            raise

    def delete_by_source(self, source: str) -> int:
        """
        Delete all documents from a specific source file.
        
        Args:
            source: The source file path or URL to delete.
            
        Returns:
            Number of documents deleted.
        """
        try:
            result = self.vectorstore.get(where={"source": source})
            ids = result.get("ids", [])
            
            if ids:
                self.vectorstore.delete(ids=ids)
                print(f"🗑️  Deleted {len(ids)} documents from source: {source}")
                return len(ids)
            else:
                print(f"ℹ️  No documents found from source: {source}")
                return 0
        except Exception as e:
            print(f"❌ Error deleting documents: {e}")
            raise

    def list_sources(self) -> list[str]:
        """
        List all unique document sources in the collection.
        
        Returns:
            List of unique source file paths/URLs.
        """
        try:
            result = self.vectorstore.get(include=["metadatas"])
            metadatas = result.get("metadatas", [])
            sources = set()
            for meta in metadatas:
                if meta and "source" in meta:
                    sources.add(meta["source"])
            return sorted(sources)
        except Exception:
            return []


def main():
    """Main function demonstrating RAG pipeline usage."""
    print("=" * 65)
    print("  RAG Pipeline")
    print("  Docling + LangChain + ChromaDB + Ollama Embeddings + Gemini")
    print("=" * 65)

    # Check Ollama connection first
    print("\n🔍 Checking Ollama connection...")
    if not check_ollama_connection():
        print("❌ Ollama server is not running!")
        print("\nTo start Ollama:")
        print("  1. Install Ollama: https://ollama.ai/download")
        print("  2. Start the server: ollama serve")
        print("  3. Pull the embedding model: ollama pull mxbai-embed-large")
        return
    print("✅ Ollama server is running")

    # Check for Google API key
    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        print("\n⚠️  GOOGLE_API_KEY environment variable not set!")
        print("\nTo get started:")
        print("  1. Get your API key from: https://aistudio.google.com/app/apikey")
        print("  2. Create a .env file with: GOOGLE_API_KEY=your_api_key_here")
        print("  3. Or export it: export GOOGLE_API_KEY=your_api_key_here")
        return

    try:
        # Initialize the RAG pipeline
        print("\n📚 Initializing RAG Pipeline...")
        rag = RAGPipeline()
        print("✅ RAG Pipeline initialized successfully!")

        # Show collection stats
        stats = rag.get_collection_stats()
        print(f"\n📊 Collection Stats:")
        print(f"   • Collection: {stats['collection_name']}")
        print(f"   • Documents: {stats['document_count']}")
        print(f"   • Storage: {stats['persist_directory']}")
        print(f"   • Embeddings: {stats['embedding_model']}")
        print(f"   • LLM: {stats['llm_model']}")

        # List existing sources
        sources = rag.list_sources()
        if sources:
            print(f"\n📁 Loaded Sources ({len(sources)}):")
            for src in sources[:5]:  # Show first 5
                print(f"   • {Path(src).name if '/' in src else src}")
            if len(sources) > 5:
                print(f"   ... and {len(sources) - 5} more")

        # Interactive demo mode
        print("\n" + "=" * 65)
        print("  Interactive Mode")
        print("=" * 65)
        print("\nCommands:")
        print("  load <path>      - Load a document (PDF, DOCX, URL, etc.)")
        print("  ask <question>   - Ask a question about loaded documents")
        print("  askv <question>  - Ask with verbose mode (shows retrieved chunks)")
        print("  search <query>   - Search for similar documents")
        print("  sources          - List all document sources")
        print("  stats            - Show collection statistics")
        print("  clear            - Clear all documents")
        print("  quit             - Exit the program")
        print()

        while True:
            try:
                user_input = input("🔹 ").strip()
                
                if not user_input:
                    continue
                
                cmd = user_input.lower()
                
                if cmd == "quit" or cmd == "exit":
                    print("👋 Goodbye!")
                    break
                
                if cmd == "stats":
                    stats = rag.get_collection_stats()
                    print(f"\n📊 Documents: {stats['document_count']}")
                    print(f"   Storage: {stats['persist_directory']}\n")
                    continue
                
                if cmd == "sources":
                    sources = rag.list_sources()
                    if sources:
                        print(f"\n📁 Sources ({len(sources)}):")
                        for src in sources:
                            print(f"   • {src}")
                    else:
                        print("\nℹ️  No documents loaded yet.")
                    print()
                    continue
                
                if cmd == "clear":
                    confirm = input("⚠️  Delete all documents? (y/N): ").strip().lower()
                    if confirm == "y":
                        rag.clear_collection()
                    continue
                
                if cmd.startswith("load "):
                    file_path = user_input[5:].strip()
                    if file_path:
                        rag.load_documents([file_path])
                    else:
                        print("⚠️  Please provide a file path")
                    continue
                
                if cmd.startswith("ask "):
                    question = user_input[4:].strip()
                    if question:
                        print("\n🤔 Thinking...")
                        # Use streaming for better UX
                        print("\n💡 Answer:")
                        for chunk in rag.stream_query(question):
                            print(chunk, end="", flush=True)
                        print("\n")
                    else:
                        print("⚠️  Please provide a question")
                    continue
                
                if cmd.startswith("askv "):
                    question = user_input[5:].strip()
                    if question:
                        # Use verbose query to show chunks
                        for output in rag.query_verbose(question):
                            print(output, end="", flush=True)
                        print()
                    else:
                        print("⚠️  Please provide a question")
                    continue
                
                if cmd.startswith("search "):
                    query = user_input[7:].strip()
                    if query:
                        results = rag.similarity_search_with_score(query, k=3)
                        print(f"\n🔍 Found {len(results)} results:")
                        for i, (doc, score) in enumerate(results, 1):
                            source = doc.metadata.get("source", "Unknown")
                            if "/" in source:
                                source = Path(source).name
                            preview = doc.page_content[:150].replace("\n", " ")
                            print(f"\n  {i}. [{source}] (score: {score:.4f})")
                            print(f"     {preview}...")
                        print()
                    else:
                        print("⚠️  Please provide a search query")
                    continue
                
                # If no command matched, treat as a question
                if not cmd.startswith(("load", "ask", "askv", "search", "stats", "sources", "clear")):
                    print("ℹ️  Tip: Use 'ask <question>' to query documents")
                    print("    Use 'askv <question>' for verbose mode (shows chunks)")
                    print("    or type a command: load, search, stats, sources, clear, quit")
                
            except KeyboardInterrupt:
                print("\n👋 Goodbye!")
                break
            except Exception as e:
                print(f"❌ Error: {e}")

    except Exception as e:
        print(f"\n❌ Initialization Error: {e}")
        import traceback
        traceback.print_exc()
        raise


if __name__ == "__main__":
    main()
