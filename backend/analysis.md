# RAG Pipeline Deep Analysis

> A comprehensive technical analysis of the Retrieval-Augmented Generation (RAG) pipeline implementation using Docling, LangChain, ChromaDB, Ollama, and Google Gemini.

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Technology Stack](#2-technology-stack)
3. [Pipeline Flow Diagram](#3-pipeline-flow-diagram)
4. [Code Deep Dive](#4-code-deep-dive)
   - [Configuration & Imports](#41-configuration--imports)
   - [RAGPipeline Class](#42-ragpipeline-class)
   - [Initialization Flow](#43-initialization-flow)
   - [Document Loading](#44-document-loading)
   - [RAG Chain Construction](#45-rag-chain-construction)
   - [Query Execution](#46-query-execution)
   - [Collection Management](#47-collection-management)
   - [Utility Functions](#48-utility-functions)
5. [Data Flow Analysis](#5-data-flow-analysis)
6. [Key Design Decisions](#6-key-design-decisions)
7. [Performance Considerations](#7-performance-considerations)

---

## 1. Architecture Overview

The RAG pipeline implements a **hybrid architecture** that combines:

- **Local Processing**: Embeddings generated locally via Ollama (no API calls)
- **Cloud LLM**: Response generation via Google Gemini API
- **Persistent Storage**: Vector embeddings stored locally in ChromaDB

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           RAG PIPELINE ARCHITECTURE                      │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐   │
│  │   Documents  │───▶│   Docling    │───▶│   HybridChunker          │   │
│  │  (PDF,DOCX,  │    │   Loader     │    │   (Semantic Chunking)    │   │
│  │   HTML,etc)  │    └──────────────┘    └────────────┬─────────────┘   │
│  └──────────────┘                                     │                  │
│                                                       ▼                  │
│                                          ┌──────────────────────────┐   │
│                                          │   Ollama Embeddings      │   │
│                                          │   (mxbai-embed-large)    │   │
│                                          │   [LOCAL - No API Call]  │   │
│                                          └────────────┬─────────────┘   │
│                                                       │                  │
│                                                       ▼                  │
│  ┌──────────────┐                        ┌──────────────────────────┐   │
│  │    User      │                        │      ChromaDB            │   │
│  │   Question   │                        │   (Vector Storage)       │   │
│  └──────┬───────┘                        │   [LOCAL - Persistent]   │   │
│         │                                └────────────┬─────────────┘   │
│         │                                             │                  │
│         ▼                                             ▼                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐   │
│  │   Embed      │───▶│   MMR        │◀───│   Similarity Search      │   │
│  │   Query      │    │   Retriever  │    │   (Top-K Documents)      │   │
│  └──────────────┘    └──────┬───────┘    └──────────────────────────┘   │
│                             │                                            │
│                             ▼                                            │
│                    ┌──────────────────────────┐                         │
│                    │   Context Formatting     │                         │
│                    │   (format_docs)          │                         │
│                    └────────────┬─────────────┘                         │
│                                 │                                        │
│                                 ▼                                        │
│  ┌──────────────┐    ┌──────────────────────────┐                       │
│  │   Prompt     │◀───│   ChatPromptTemplate     │                       │
│  │   Template   │    │   (Study Assistant)      │                       │
│  └──────┬───────┘    └──────────────────────────┘                       │
│         │                                                                │
│         ▼                                                                │
│  ┌──────────────────────────┐    ┌──────────────────────────┐           │
│  │   Google Gemini LLM      │───▶│   StrOutputParser        │           │
│  │   (gemini-2.5-flash)     │    │   (Final Response)       │           │
│  │   [CLOUD API]            │    └──────────────────────────┘           │
│  └──────────────────────────┘                                           │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Technology Stack

| Component | Technology | Purpose | Location |
|-----------|------------|---------|----------|
| **Document Loader** | Docling + LangChain | Parse PDF, DOCX, HTML, PPTX, etc. | Local |
| **Chunking** | HybridChunker | Semantic-aware text splitting | Local |
| **Embeddings** | Ollama (mxbai-embed-large) | Convert text → vectors | Local |
| **Vector Store** | ChromaDB | Store & search embeddings | Local (Persistent) |
| **Retriever** | MMR (Maximum Marginal Relevance) | Diverse document retrieval | Local |
| **LLM** | Google Gemini 2.5 Flash | Generate responses | Cloud API |
| **Framework** | LangChain (LCEL) | Orchestrate pipeline | Local |

### Why This Stack?

1. **Ollama for Embeddings**: Zero API costs, full privacy, fast local inference
2. **Docling**: Superior document parsing with layout understanding
3. **ChromaDB**: Simple, persistent, no external database required
4. **Gemini**: Cost-effective, high-quality responses, generous free tier
5. **LCEL**: Modern, composable, streaming-first chain construction

---

## 3. Pipeline Flow Diagram

### Document Ingestion Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  File Path  │────▶│  Docling    │────▶│  Hybrid     │────▶│  LangChain  │
│  or URL     │     │  Parser     │     │  Chunker    │     │  Documents  │
└─────────────┘     └─────────────┘     └─────────────┘     └──────┬──────┘
                                                                    │
    ┌───────────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Ollama     │────▶│  Vector     │────▶│  ChromaDB   │
│  Embed      │     │  Embeddings │     │  Storage    │
└─────────────┘     └─────────────┘     └─────────────┘
```

### Query Execution Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  User       │────▶│  Embed      │────▶│  MMR        │────▶│  Top-K      │
│  Question   │     │  Query      │     │  Search     │     │  Documents  │
└─────────────┘     └─────────────┘     └─────────────┘     └──────┬──────┘
                                                                    │
    ┌───────────────────────────────────────────────────────────────┘
    │
    ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Format     │────▶│  Build      │────▶│  Gemini     │────▶│  Response   │
│  Context    │     │  Prompt     │     │  Generate   │     │  to User    │
└─────────────┘     └─────────────┘     └─────────────┘     └─────────────┘
```

---

## 4. Code Deep Dive

### 4.1 Configuration & Imports

```python
# =============================================================================
# IMPORTS BREAKDOWN
# =============================================================================

# Standard Library
import os                    # Environment variable access
from pathlib import Path     # Cross-platform path handling
from typing import Iterator  # Type hints for generators

# Environment Management
from dotenv import load_dotenv  # Load .env file variables

# LangChain Core Components
from langchain_core.prompts import ChatPromptTemplate      # Prompt templating
from langchain_core.runnables import RunnablePassthrough   # LCEL passthrough
from langchain_core.output_parsers import StrOutputParser  # Parse LLM output
from langchain_core.documents import Document              # Document data class

# Document Loading (Docling Integration)
from langchain_docling import DoclingLoader                # Main document loader
from langchain_docling.loader import ExportType            # Export format enum
from docling.chunking import HybridChunker                 # Smart chunking

# Vector Storage
from langchain_chroma import Chroma                        # ChromaDB wrapper

# Embeddings (Local)
from langchain_ollama import OllamaEmbeddings              # Ollama embeddings

# LLM (Cloud)
from langchain_google_genai import ChatGoogleGenerativeAI  # Gemini LLM
```

**Key Configuration Constants:**

```python
# ChromaDB settings
CHROMA_PERSIST_DIR = Path("./chroma_db")  # Where vectors are stored
COLLECTION_NAME = "study_documents"        # Collection identifier

# Ollama Embeddings settings (local)
OLLAMA_BASE_URL = "http://localhost:11434"  # Default Ollama port
EMBEDDING_MODEL = "mxbai-embed-large"       # 334M param embedding model

# Gemini LLM settings
LLM_MODEL = "gemini-2.5-flash"  # Fast, cost-effective model

# RAG settings
TOP_K = 5          # Documents to retrieve per query
CHUNK_SIZE = 512   # Target tokens per chunk
```

---

### 4.2 RAGPipeline Class

The `RAGPipeline` class is the core orchestrator. Here's its structure:

```python
class RAGPipeline:
    """
    Main RAG pipeline class with the following responsibilities:
    
    ┌─────────────────────────────────────────────────────────────┐
    │                    RAGPipeline Class                        │
    ├─────────────────────────────────────────────────────────────┤
    │  Attributes:                                                 │
    │  ├── api_key: str              # Google API key             │
    │  ├── persist_directory: Path   # ChromaDB storage path      │
    │  ├── collection_name: str      # Vector collection name     │
    │  ├── ollama_base_url: str      # Ollama server URL          │
    │  ├── embedding_model: str      # Ollama model name          │
    │  ├── embeddings: OllamaEmbeddings   # Embedding instance    │
    │  ├── llm: ChatGoogleGenerativeAI    # LLM instance          │
    │  ├── vectorstore: Chroma            # Vector store          │
    │  └── rag_chain: Runnable            # LCEL chain            │
    ├─────────────────────────────────────────────────────────────┤
    │  Methods:                                                    │
    │  ├── __init__()                 # Initialize all components │
    │  ├── _init_vectorstore()        # Create/load ChromaDB      │
    │  ├── _create_rag_chain()        # Build LCEL chain          │
    │  ├── query()                    # Simple Q&A                │
    │  ├── query_with_sources()       # Q&A with source docs      │
    │  ├── stream_query()             # Streaming response        │
    │  ├── load_documents()           # Ingest documents          │
    │  ├── load_documents_lazy()      # Memory-efficient loading  │
    │  ├── similarity_search()        # Direct vector search      │
    │  ├── similarity_search_with_scores()  # Search + scores     │
    │  ├── get_collection_stats()     # Collection info           │
    │  ├── clear_collection()         # Delete all docs           │
    │  ├── delete_by_source()         # Delete specific source    │
    │  └── list_sources()             # List all sources          │
    └─────────────────────────────────────────────────────────────┘
    """
```

---

### 4.3 Initialization Flow

The `__init__` method sets up all pipeline components in a specific order:

```python
def __init__(
    self,
    google_api_key: str | None = None,
    ollama_base_url: str = OLLAMA_BASE_URL,
    embedding_model: str = EMBEDDING_MODEL,
    persist_directory: Path = CHROMA_PERSIST_DIR,
    collection_name: str = COLLECTION_NAME,
) -> None:
```

**Initialization Sequence:**

```
Step 1: Validate API Key
        ↓
        ├── Check parameter
        ├── Fallback to GOOGLE_API_KEY env var
        └── Raise ValueError if missing

Step 2: Store Configuration
        ↓
        ├── persist_directory (Path)
        ├── collection_name (str)
        ├── ollama_base_url (str)
        └── embedding_model (str)

Step 3: Create Directory
        ↓
        └── persist_directory.mkdir(parents=True, exist_ok=True)

Step 4: Initialize Ollama Embeddings
        ↓
        └── OllamaEmbeddings(
                model=embedding_model,
                base_url=ollama_base_url
            )

Step 5: Initialize Gemini LLM
        ↓
        └── ChatGoogleGenerativeAI(
                model=LLM_MODEL,
                google_api_key=api_key,
                temperature=0.3,
                max_output_tokens=2048
            )

Step 6: Initialize Vector Store
        ↓
        └── _init_vectorstore() → Chroma instance

Step 7: Create RAG Chain
        ↓
        └── _create_rag_chain() → LCEL Runnable
```

**Embedding Model Initialization:**

```python
self.embeddings = OllamaEmbeddings(
    model=embedding_model,      # "mxbai-embed-large"
    base_url=ollama_base_url,   # "http://localhost:11434"
)
```

- **mxbai-embed-large**: A 334M parameter model producing 1024-dimensional embeddings
- **Local Inference**: No API calls, complete privacy
- **Tokenizer**: Uses same tokenizer for HybridChunker alignment

**LLM Initialization:**

```python
self.llm = ChatGoogleGenerativeAI(
    model=LLM_MODEL,              # "gemini-2.5-flash"
    google_api_key=self.api_key,  # From env or parameter
    temperature=0.3,              # Lower = more focused
    max_output_tokens=2048,       # Response length limit
)
```

- **temperature=0.3**: Slightly creative but mostly factual
- **max_output_tokens=2048**: Sufficient for detailed study answers

---

### 4.4 Document Loading

The document loading process transforms raw files into searchable vector embeddings:

```python
def load_documents(
    self,
    file_paths: list[str],
    use_chunking: bool = True,
) -> int:
```

**Document Loading Pipeline:**

```
                    ┌─────────────────────────────────────┐
                    │           Input Files               │
                    │  (PDF, DOCX, HTML, PPTX, URL, etc.) │
                    └─────────────────┬───────────────────┘
                                      │
                                      ▼
                    ┌─────────────────────────────────────┐
                    │          DoclingLoader              │
                    │                                     │
                    │  • Advanced layout detection        │
                    │  • Table extraction                 │
                    │  • Image OCR capability             │
                    │  • Multi-format support             │
                    └─────────────────┬───────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │                                   │
                    ▼                                   ▼
    ┌───────────────────────────┐     ┌───────────────────────────┐
    │   use_chunking=True       │     │   use_chunking=False      │
    │                           │     │                           │
    │   ExportType.DOC_CHUNKS   │     │   ExportType.MARKDOWN     │
    │   + HybridChunker         │     │   (Full document export)  │
    └─────────────┬─────────────┘     └─────────────┬─────────────┘
                  │                                 │
                  └─────────────┬───────────────────┘
                                │
                                ▼
                    ┌─────────────────────────────────────┐
                    │         HybridChunker               │
                    │                                     │
                    │  tokenizer=embedding_model          │
                    │  max_tokens=512                     │
                    │  merge_peers=True                   │
                    │                                     │
                    │  • Semantic boundary detection      │
                    │  • Heading/paragraph awareness      │
                    │  • Token-accurate splitting         │
                    │  • Small chunk merging              │
                    └─────────────────┬───────────────────┘
                                      │
                                      ▼
                    ┌─────────────────────────────────────┐
                    │    List[Document] (LangChain)       │
                    │                                     │
                    │  Each Document contains:            │
                    │  • page_content: str                │
                    │  • metadata: dict                   │
                    │    └── source: original file path   │
                    └─────────────────┬───────────────────┘
                                      │
                                      ▼
                    ┌─────────────────────────────────────┐
                    │      Ollama Embeddings              │
                    │      (mxbai-embed-large)            │
                    │                                     │
                    │  Input:  "chunk of text..."         │
                    │  Output: [0.023, -0.451, ..., 0.89] │
                    │          (1024 dimensions)          │
                    └─────────────────┬───────────────────┘
                                      │
                                      ▼
                    ┌─────────────────────────────────────┐
                    │           ChromaDB                  │
                    │                                     │
                    │  vectorstore.add_documents(docs)    │
                    │                                     │
                    │  Stores:                            │
                    │  • Vector embeddings                │
                    │  • Original text (page_content)     │
                    │  • Metadata (source, etc.)          │
                    │  • Auto-generated IDs               │
                    └─────────────────────────────────────┘
```

**HybridChunker Configuration:**

```python
chunker=HybridChunker(
    tokenizer=self.embedding_model,  # Aligns with embedding tokenization
    max_tokens=CHUNK_SIZE,           # 512 tokens per chunk
    merge_peers=True,                # Combine small consecutive chunks
)
```

- **tokenizer alignment**: Uses same tokenizer as embedding model for accurate chunk sizes
- **merge_peers=True**: Prevents very small chunks that lack context
- **max_tokens=512**: Optimal for retrieval (not too long, not too short)

**Lazy Loading for Large Document Sets:**

```python
def load_documents_lazy(
    self,
    file_paths: list[str],
    batch_size: int = 10,
) -> int:
```

```
                    ┌─────────────────────────────────────┐
                    │          loader.lazy_load()         │
                    │          (Generator)                │
                    └─────────────────┬───────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │                                   │
                    ▼                                   ▼
    ┌───────────────────────────┐     ┌───────────────────────────┐
    │   doc 1                   │     │   doc 2                   │
    │   doc 2     → batch[]     │     │   ...                     │
    │   ...                     │     │   doc N     → batch[]     │
    │   doc 10                  │     │                           │
    └─────────────┬─────────────┘     └─────────────┬─────────────┘
                  │                                 │
                  ▼                                 ▼
    ┌───────────────────────────┐     ┌───────────────────────────┐
    │  add_documents(batch)     │     │  add_documents(batch)     │
    │  (Process 10 at a time)   │     │  (Final batch)            │
    └───────────────────────────┘     └───────────────────────────┘
```

---

### 4.5 RAG Chain Construction

The RAG chain is built using **LangChain Expression Language (LCEL)**:

```python
def _create_rag_chain(self):
```

**Chain Architecture:**

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          LCEL RAG Chain                                  │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Input: question (str)                                                   │
│         ↓                                                                │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Step 1: Parallel Execution                                       │    │
│  │                                                                   │    │
│  │  {                                                                │    │
│  │    "context": retriever | format_docs,                           │    │
│  │    "question": RunnablePassthrough()                             │    │
│  │  }                                                                │    │
│  │                                                                   │    │
│  │  ┌─────────────────┐    ┌─────────────────┐                      │    │
│  │  │ retriever       │    │ RunnablePass-   │                      │    │
│  │  │ (MMR search)    │    │ through()       │                      │    │
│  │  └────────┬────────┘    └────────┬────────┘                      │    │
│  │           │                      │                                │    │
│  │           ▼                      │                                │    │
│  │  ┌─────────────────┐             │                                │    │
│  │  │ format_docs()   │             │                                │    │
│  │  │ (Format context)│             │                                │    │
│  │  └────────┬────────┘             │                                │    │
│  │           │                      │                                │    │
│  │           ▼                      ▼                                │    │
│  │  {"context": "...", "question": "..."}                           │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│         ↓                                                                │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Step 2: Prompt Template                                          │    │
│  │                                                                   │    │
│  │  ChatPromptTemplate.from_template(                               │    │
│  │    """You are a helpful study assistant...                       │    │
│  │                                                                   │    │
│  │    Context: {context}                                            │    │
│  │    Question: {question}                                          │    │
│  │    Answer:"""                                                    │    │
│  │  )                                                                │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│         ↓                                                                │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Step 3: LLM Invocation                                           │    │
│  │                                                                   │    │
│  │  self.llm (ChatGoogleGenerativeAI)                               │    │
│  │  → Sends prompt to Gemini API                                    │    │
│  │  → Returns AIMessage                                             │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│         ↓                                                                │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Step 4: Output Parsing                                           │    │
│  │                                                                   │    │
│  │  StrOutputParser()                                               │    │
│  │  → Extracts .content from AIMessage                              │    │
│  │  → Returns plain string                                          │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│         ↓                                                                │
│  Output: answer (str)                                                    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

**MMR Retriever Configuration:**

```python
retriever = self.vectorstore.as_retriever(
    search_type="mmr",
    search_kwargs={
        "k": TOP_K,           # Return 5 documents
        "fetch_k": TOP_K * 2, # Fetch 10 candidates first
        "lambda_mult": 0.7,   # 70% relevance, 30% diversity
    },
)
```

**MMR (Maximum Marginal Relevance) Explained:**

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    MMR Retrieval Process                                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Step 1: Fetch fetch_k (10) candidates by pure similarity               │
│          ↓                                                               │
│  Step 2: Score each candidate:                                          │
│                                                                          │
│          MMR = λ * Sim(doc, query) - (1-λ) * max(Sim(doc, selected))    │
│                                                                          │
│          Where:                                                          │
│          • λ (lambda_mult) = 0.7                                        │
│          • Sim = cosine similarity                                       │
│          • selected = already selected documents                         │
│          ↓                                                               │
│  Step 3: Iteratively select k (5) documents with highest MMR            │
│          ↓                                                               │
│  Result: Diverse yet relevant documents                                  │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

**Context Formatting Function:**

```python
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
```

**Output Format:**

```
[Source 1: chapter1.pdf]
This is the content of the first retrieved chunk...

---

[Source 2: notes.docx]
This is the content of the second retrieved chunk...

---

[Source 3: lecture.pdf]
This is the content of the third retrieved chunk...
```

---

### 4.6 Query Execution

Three query methods are provided for different use cases:

#### Simple Query

```python
def query(self, question: str) -> str:
    if not question or not question.strip():
        raise ValueError("Question cannot be empty")
    return self.rag_chain.invoke(question)
```

```
User: "What is photosynthesis?"
         ↓
    rag_chain.invoke()
         ↓
    Returns: "Photosynthesis is the process by which plants..."
```

#### Query with Sources

```python
def query_with_sources(self, question: str) -> dict:
```

```
User: "What is photosynthesis?"
         ↓
    1. similarity_search() → Get relevant docs
    2. Format context manually
    3. Create new prompt chain
    4. Invoke LLM
         ↓
    Returns: {
        "answer": "Photosynthesis is...",
        "sources": [
            {"source": "biology.pdf", "content": "..."},
            {"source": "notes.docx", "content": "..."}
        ]
    }
```

#### Streaming Query

```python
def stream_query(self, question: str) -> Iterator[str]:
    if not question or not question.strip():
        raise ValueError("Question cannot be empty")
    
    for chunk in self.rag_chain.stream(question):
        yield chunk
```

```
User: "What is photosynthesis?"
         ↓
    rag_chain.stream()
         ↓
    Yields: "Photo" → "synthesis" → " is" → " the" → " process" → ...
```

---

### 4.7 Collection Management

#### Similarity Search Methods

```python
def similarity_search(
    self, 
    query: str, 
    k: int = TOP_K,
    filter_dict: dict | None = None,
) -> list[Document]:
```

```
# Basic search
docs = rag.similarity_search("machine learning", k=3)

# Filtered search (only from specific source)
docs = rag.similarity_search(
    "machine learning",
    k=3,
    filter_dict={"source": "textbook.pdf"}
)
```

#### Search with Scores

```python
def similarity_search_with_scores(
    self, 
    query: str, 
    k: int = TOP_K,
) -> list[tuple[Document, float]]:
```

```
results = rag.similarity_search_with_scores("neural networks", k=3)

for doc, score in results:
    print(f"Score: {score:.4f} - {doc.page_content[:50]}...")

# Output:
# Score: 0.2341 - Neural networks are computing systems inspired by...
# Score: 0.3892 - Deep learning uses multiple layers of neural...
# Score: 0.4521 - Artificial neurons are the basic units of...
```

#### Collection Statistics

```python
def get_collection_stats(self) -> dict:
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
```

#### Clear Collection

```python
def clear_collection(self) -> int:
    result = self.vectorstore.get()
    ids = result.get("ids", [])
    
    if ids:
        self.vectorstore.delete(ids=ids)
        return len(ids)
    return 0
```

#### Delete by Source

```python
def delete_by_source(self, source: str) -> int:
    result = self.vectorstore.get(where={"source": source})
    ids = result.get("ids", [])
    
    if ids:
        self.vectorstore.delete(ids=ids)
        return len(ids)
    return 0
```

#### List Sources

```python
def list_sources(self) -> list[str]:
    result = self.vectorstore.get(include=["metadatas"])
    metadatas = result.get("metadatas", [])
    sources = set()
    for meta in metadatas:
        if meta and "source" in meta:
            sources.add(meta["source"])
    return sorted(sources)
```

---

### 4.8 Utility Functions

#### Ollama Connection Check

```python
def check_ollama_connection(base_url: str = OLLAMA_BASE_URL) -> bool:
    import urllib.request
    import urllib.error
    
    try:
        req = urllib.request.Request(f"{base_url}/api/tags")
        with urllib.request.urlopen(req, timeout=5) as response:
            return response.status == 200
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError):
        return False
```

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    Ollama Connection Check                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  Request: GET http://localhost:11434/api/tags                           │
│           (Timeout: 5 seconds)                                          │
│           ↓                                                              │
│  ┌─────────────────┐                     ┌─────────────────┐            │
│  │ Status 200      │ → Return True       │ Any Error       │ → False   │
│  │ (Ollama running)│                     │ (Not running)   │            │
│  └─────────────────┘                     └─────────────────┘            │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Data Flow Analysis

### Complete Data Flow: Document to Answer

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    COMPLETE DATA FLOW                                    │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  INGESTION PHASE                                                         │
│  ═══════════════                                                         │
│                                                                          │
│  User                                                                    │
│    │                                                                     │
│    │ load_documents(["biology.pdf", "notes.docx"])                      │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ biology.pdf                                                      │    │
│  │ ┌───────────────────────────────────────────────────────────┐   │    │
│  │ │ Chapter 1: Photosynthesis                                  │   │    │
│  │ │ Photosynthesis is the process by which plants convert     │   │    │
│  │ │ sunlight into chemical energy...                          │   │    │
│  │ │                                                            │   │    │
│  │ │ Chapter 2: Cellular Respiration                           │   │    │
│  │ │ Cellular respiration is the process...                    │   │    │
│  │ └───────────────────────────────────────────────────────────┘   │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ Docling Parser                                                      │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Parsed Document Structure                                        │    │
│  │ ├── Headings detected                                            │    │
│  │ ├── Paragraphs extracted                                         │    │
│  │ ├── Tables converted                                             │    │
│  │ └── Images OCR'd (if applicable)                                 │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ HybridChunker (512 tokens, semantic boundaries)                    │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Chunks (LangChain Documents)                                     │    │
│  │                                                                   │    │
│  │ ┌─────────────────────────────────────────────────────────────┐ │    │
│  │ │ Document 1                                                   │ │    │
│  │ │ page_content: "Chapter 1: Photosynthesis\nPhotosynthesis..." │ │    │
│  │ │ metadata: {"source": "biology.pdf"}                          │ │    │
│  │ └─────────────────────────────────────────────────────────────┘ │    │
│  │ ┌─────────────────────────────────────────────────────────────┐ │    │
│  │ │ Document 2                                                   │ │    │
│  │ │ page_content: "...sunlight into chemical energy. The..."    │ │    │
│  │ │ metadata: {"source": "biology.pdf"}                          │ │    │
│  │ └─────────────────────────────────────────────────────────────┘ │    │
│  │ ... (more chunks)                                                │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ Ollama Embeddings (mxbai-embed-large)                              │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Vector Embeddings                                                │    │
│  │                                                                   │    │
│  │ Chunk 1 → [0.023, -0.451, 0.892, ..., 0.134]  (1024 dims)       │    │
│  │ Chunk 2 → [0.156, -0.234, 0.567, ..., 0.891]  (1024 dims)       │    │
│  │ ...                                                               │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ ChromaDB Storage                                                    │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ ChromaDB Collection: "study_documents"                           │    │
│  │ ┌─────────────────────────────────────────────────────────────┐ │    │
│  │ │ ID: abc123                                                   │ │    │
│  │ │ Vector: [0.023, -0.451, ...]                                │ │    │
│  │ │ Document: "Chapter 1: Photosynthesis..."                    │ │    │
│  │ │ Metadata: {"source": "biology.pdf"}                         │ │    │
│  │ └─────────────────────────────────────────────────────────────┘ │    │
│  │ ┌─────────────────────────────────────────────────────────────┐ │    │
│  │ │ ID: def456                                                   │ │    │
│  │ │ Vector: [0.156, -0.234, ...]                                │ │    │
│  │ │ Document: "...sunlight into chemical energy..."             │ │    │
│  │ │ Metadata: {"source": "biology.pdf"}                         │ │    │
│  │ └─────────────────────────────────────────────────────────────┘ │    │
│  │ ... (persisted to ./chroma_db/)                                  │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                          │
│  ═══════════════════════════════════════════════════════════════════    │
│                                                                          │
│  QUERY PHASE                                                             │
│  ═══════════                                                             │
│                                                                          │
│  User                                                                    │
│    │                                                                     │
│    │ query("What is photosynthesis?")                                   │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Question Embedding                                               │    │
│  │                                                                   │    │
│  │ "What is photosynthesis?" → [0.045, -0.389, 0.721, ..., 0.234]  │    │
│  │                              (1024 dims via Ollama)              │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ MMR Retrieval (k=5, fetch_k=10, lambda=0.7)                        │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Retrieved Documents (Top 5)                                      │    │
│  │                                                                   │    │
│  │ 1. "Photosynthesis is the process by which plants..."           │    │
│  │ 2. "The light-dependent reactions occur in thylakoids..."       │    │
│  │ 3. "Chlorophyll absorbs light energy primarily in..."           │    │
│  │ 4. "The Calvin cycle uses ATP and NADPH to..."                  │    │
│  │ 5. "Plants release oxygen as a byproduct of..."                 │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ format_docs()                                                       │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Formatted Context                                                │    │
│  │                                                                   │    │
│  │ [Source 1: biology.pdf]                                          │    │
│  │ Photosynthesis is the process by which plants...                 │    │
│  │                                                                   │    │
│  │ ---                                                               │    │
│  │                                                                   │    │
│  │ [Source 2: biology.pdf]                                          │    │
│  │ The light-dependent reactions occur in thylakoids...             │    │
│  │                                                                   │    │
│  │ ... (3 more sources)                                              │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ ChatPromptTemplate                                                  │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Complete Prompt                                                  │    │
│  │                                                                   │    │
│  │ You are a helpful study assistant. Use the following context    │    │
│  │ to answer the question.                                          │    │
│  │                                                                   │    │
│  │ Instructions:                                                     │    │
│  │ - Base your answer primarily on the provided context            │    │
│  │ - If the context doesn't contain enough information, say so     │    │
│  │ - Be concise but thorough in your explanations                  │    │
│  │ - Use bullet points or numbered lists for complex answers       │    │
│  │ - Cite sources when possible                                     │    │
│  │                                                                   │    │
│  │ Context:                                                          │    │
│  │ [Source 1: biology.pdf]                                          │    │
│  │ Photosynthesis is the process...                                 │    │
│  │ ...                                                               │    │
│  │                                                                   │    │
│  │ Question: What is photosynthesis?                                │    │
│  │                                                                   │    │
│  │ Answer:                                                           │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ Google Gemini API (gemini-2.5-flash)                               │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ LLM Response (AIMessage)                                         │    │
│  │                                                                   │    │
│  │ content: "Photosynthesis is the biological process by which     │    │
│  │ plants, algae, and some bacteria convert light energy           │    │
│  │ (usually from the sun) into chemical energy stored in glucose.  │    │
│  │                                                                   │    │
│  │ Key points:                                                       │    │
│  │ • Occurs primarily in chloroplasts                               │    │
│  │ • Requires sunlight, water, and carbon dioxide                   │    │
│  │ • Produces glucose and oxygen as a byproduct                     │    │
│  │ • Consists of light-dependent and light-independent reactions   │    │
│  │                                                                   │    │
│  │ [Based on Source 1: biology.pdf]"                                │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    │ StrOutputParser()                                                   │
│    ▼                                                                     │
│  ┌─────────────────────────────────────────────────────────────────┐    │
│  │ Final Response (str)                                             │    │
│  │                                                                   │    │
│  │ "Photosynthesis is the biological process by which plants..."   │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│    │                                                                     │
│    ▼                                                                     │
│  User receives answer                                                    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Key Design Decisions

### 6.1 Local Embeddings (Ollama) vs Cloud Embeddings

| Aspect | Ollama (Local) | Cloud (OpenAI/Google) |
|--------|---------------|----------------------|
| **Cost** | Free | Pay per token |
| **Privacy** | Complete | Data sent to cloud |
| **Latency** | ~50-100ms | ~200-500ms |
| **Quality** | Very Good (mxbai) | Excellent |
| **Offline** | Yes | No |

**Decision**: Use Ollama for cost savings and privacy, while accepting slightly lower embedding quality.

### 6.2 HybridChunker vs RecursiveCharacterTextSplitter

| Aspect | HybridChunker | RecursiveCharacterTextSplitter |
|--------|--------------|-------------------------------|
| **Boundary Detection** | Semantic (headings, paragraphs) | Character-based (split chars) |
| **Token Accuracy** | Exact (uses tokenizer) | Approximate (character count) |
| **Context Preservation** | High | Medium |
| **Complexity** | Higher | Lower |

**Decision**: Use HybridChunker for better semantic coherence in chunks.

### 6.3 MMR vs Pure Similarity Search

| Aspect | MMR | Pure Similarity |
|--------|-----|-----------------|
| **Diversity** | High (penalizes similar docs) | Low (may return redundant) |
| **Relevance** | Balanced (lambda=0.7) | Maximum |
| **Coverage** | Better topic coverage | May miss related topics |

**Decision**: Use MMR with lambda=0.7 to balance relevance with diversity.

### 6.4 ChromaDB vs Other Vector Stores

| Aspect | ChromaDB | Pinecone | Weaviate |
|--------|----------|----------|----------|
| **Setup** | Zero config | Cloud setup | Docker/Cloud |
| **Persistence** | Local files | Cloud | Local/Cloud |
| **Cost** | Free | Pay per vector | Free/Paid |
| **Scale** | Small-Medium | Large | Large |

**Decision**: Use ChromaDB for simplicity and zero external dependencies.

---

## 7. Performance Considerations

### 7.1 Memory Usage

```
Component               Approximate Memory
─────────────────────────────────────────
Ollama (mxbai-embed)    ~2-3 GB GPU/RAM
ChromaDB (loaded)       ~50 MB + data
LangChain runtime       ~100-200 MB
Python interpreter      ~50 MB
─────────────────────────────────────────
Total                   ~2.5-4 GB
```

### 7.2 Latency Breakdown

```
Operation                     Typical Latency
─────────────────────────────────────────────
Document parsing (Docling)    100-500ms/page
Chunk embedding (Ollama)      50-100ms/chunk
Vector storage (ChromaDB)     1-5ms/chunk
Query embedding              50-100ms
Vector search (MMR)          10-50ms
LLM generation (Gemini)      500-2000ms
─────────────────────────────────────────────
Total query time             ~1-3 seconds
```

### 7.3 Scaling Considerations

- **Document Count**: ChromaDB handles 100k+ documents efficiently
- **Batch Loading**: Use `load_documents_lazy()` for large document sets
- **Concurrent Queries**: LangChain chains are thread-safe
- **Persistence**: ChromaDB auto-persists, restart is instant

### 7.4 Optimization Tips

1. **Batch document loading**: Load multiple files in one call
2. **Lazy loading**: Use for large document sets (1000+ files)
3. **Chunk size tuning**: 512 tokens is optimal for most use cases
4. **Retriever k value**: Start with k=5, increase if needed
5. **Streaming**: Use `stream_query()` for better UX on long answers

---

## Summary

This RAG pipeline implements a production-ready document Q&A system with:

- **Robust document parsing** via Docling (PDF, DOCX, HTML, etc.)
- **Semantic chunking** via HybridChunker for context-aware splits
- **Local embeddings** via Ollama for privacy and cost savings
- **Persistent storage** via ChromaDB for instant restarts
- **Diverse retrieval** via MMR for comprehensive answers
- **High-quality generation** via Google Gemini

The architecture prioritizes **local processing** where possible while leveraging **cloud LLMs** for generation quality, resulting in a cost-effective and privacy-conscious solution.

---

*Generated for the Capstone Study App Backend*
*Last Updated: January 2026*
