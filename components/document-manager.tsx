"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import type { SourcesResponse } from "@/lib/types";
import {
  FileIcon,
  FolderXIcon,
  GlobeIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
  UploadCloudIcon,
  XIcon,
} from "lucide-react";

interface DocumentManagerProps {
  onClose: () => void;
  onRefresh: () => void;
  sources: SourcesResponse | null;
}

export default function DocumentManager({
  onClose,
  onRefresh,
  sources,
}: DocumentManagerProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deletingSource, setDeletingSource] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;

      setIsUploading(true);
      setUploadProgress(0);
      setUploadMessage("");

      const totalFiles = files.length;
      let completedFiles = 0;

      for (const file of Array.from(files)) {
        setUploadMessage(`Uploading ${file.name}...`);
        
        const formData = new FormData();
        formData.append("file", file);

        try {
          const response = await fetch("/api/documents/upload?use_chunking=true", {
            method: "POST",
            body: formData,
          });

          if (!response.ok) {
            const error = await response.json();
            console.error(`Failed to upload ${file.name}:`, error);
            setUploadMessage(`Failed to upload ${file.name}`);
          } else {
            const result = await response.json();
            setUploadMessage(
              `Uploaded ${file.name}: ${result.chunks_added} chunks added`
            );
          }
        } catch (error) {
          console.error(`Upload error for ${file.name}:`, error);
          setUploadMessage(`Error uploading ${file.name}`);
        }

        completedFiles++;
        setUploadProgress((completedFiles / totalFiles) * 100);
      }

      setIsUploading(false);
      onRefresh();

      // Clear the message after a delay
      setTimeout(() => {
        setUploadMessage("");
        setUploadProgress(0);
      }, 3000);
    },
    [onRefresh]
  );

  const handleLoadUrl = async () => {
    if (!urlInput.trim()) return;

    setIsLoadingUrl(true);
    setUploadMessage(`Loading URL...`);

    try {
      const response = await fetch("/api/documents/load-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.trim(), useChunking: true }),
      });

      if (!response.ok) {
        const error = await response.json();
        setUploadMessage(`Failed to load URL: ${error.error}`);
      } else {
        const result = await response.json();
        setUploadMessage(`Loaded URL: ${result.chunks_added} chunks added`);
        setUrlInput("");
        onRefresh();
      }
    } catch (error) {
      console.error("Load URL error:", error);
      setUploadMessage("Error loading URL");
    } finally {
      setIsLoadingUrl(false);
      setTimeout(() => setUploadMessage(""), 3000);
    }
  };

  const handleDeleteSource = async (source: string) => {
    setDeletingSource(source);

    try {
      const params = new URLSearchParams({ source });
      const response = await fetch(`/api/documents/delete?${params}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        console.error("Failed to delete source");
      }

      onRefresh();
    } catch (error) {
      console.error("Delete error:", error);
    } finally {
      setDeletingSource(null);
    }
  };

  const handleClearAll = async () => {
    setIsDeletingAll(true);

    try {
      const response = await fetch("/api/documents/clear", {
        method: "DELETE",
      });

      if (!response.ok) {
        console.error("Failed to clear all documents");
      }

      onRefresh();
    } catch (error) {
      console.error("Clear all error:", error);
    } finally {
      setIsDeletingAll(false);
    }
  };

  const getFileName = (path: string) => {
    // Extract filename from path
    const parts = path.split(/[/\\]/);
    return parts[parts.length - 1];
  };

  const isUrl = (source: string) => {
    return source.startsWith("http://") || source.startsWith("https://");
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-semibold">Document Manager</h2>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onRefresh}
            className="h-8 w-8"
            aria-label="Refresh sources"
          >
            <RefreshCwIcon className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-8 w-8"
            aria-label="Close document manager"
          >
            <XIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Upload Section */}
      <div className="space-y-3 border-b p-4">
        {/* File Upload */}
        <div
          className={`rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
            isUploading
              ? "border-primary bg-primary/5"
              : isDragging
                ? "border-primary bg-primary/10"
                : "border-muted-foreground/25 hover:border-primary/50"
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            handleFileUpload(e.dataTransfer.files);
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.html,.md,.txt"
            className="hidden"
            onChange={(e) => handleFileUpload(e.target.files)}
          />

          {isUploading ? (
            <div className="space-y-2">
              <Loader2Icon className="mx-auto h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">{uploadMessage}</p>
              <Progress value={uploadProgress} className="h-2" />
            </div>
          ) : (
            <div className="space-y-2">
              <UploadCloudIcon className="mx-auto h-8 w-8 text-muted-foreground" />
              <div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-sm font-medium text-primary hover:underline focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 rounded"
                  aria-label="Upload files"
                >
                  Click to upload
                </button>
                <span className="text-sm text-muted-foreground">
                  {" "}
                  or drag and drop
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                PDF, DOCX, PPTX, HTML, MD, TXT
              </p>
            </div>
          )}
        </div>

        {/* URL Input */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <GlobeIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Enter URL to load..."
              className="pl-9"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleLoadUrl();
                }
              }}
            />
          </div>
          <Button
            onClick={handleLoadUrl}
            disabled={!urlInput.trim() || isLoadingUrl}
            size="icon"
            aria-label="Load URL"
          >
            {isLoadingUrl ? (
              <Loader2Icon className="h-4 w-4 animate-spin" />
            ) : (
              <PlusIcon className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Status Message */}
        {uploadMessage && !isUploading && (
          <p className="text-center text-sm text-muted-foreground">
            {uploadMessage}
          </p>
        )}
      </div>

      {/* Sources List */}
      <div className="flex-1 overflow-hidden">
        <div className="flex items-center justify-between border-b px-4 py-2">
          <span className="text-sm font-medium">
            Sources ({sources?.count || 0})
          </span>
          {sources && sources.count > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1 text-destructive hover:text-destructive"
                  disabled={isDeletingAll}
                >
                  {isDeletingAll ? (
                    <Loader2Icon className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2Icon className="h-3 w-3" />
                  )}
                  Clear All
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear All Documents</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete all {sources.count} document
                    sources and their embeddings. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={handleClearAll}
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  >
                    Delete All
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>

        <ScrollArea className="h-[calc(100%-40px)]">
          {!sources || sources.count === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
              <FolderXIcon className="h-12 w-12 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                No documents uploaded yet
              </p>
              <p className="text-xs text-muted-foreground">
                Upload files or load URLs to get started
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {sources.sources.map((source) => (
                <div
                  key={source}
                  className="group flex items-center justify-between gap-2 px-4 py-2 hover:bg-muted/50"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isUrl(source) ? (
                      <GlobeIcon className="h-4 w-4 shrink-0 text-blue-500" />
                    ) : (
                      <FileIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <span
                      className="truncate text-sm"
                      title={source}
                    >
                      {getFileName(source)}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
                    onClick={() => handleDeleteSource(source)}
                    disabled={deletingSource === source}
                    aria-label={`Delete ${getFileName(source)}`}
                  >
                    {deletingSource === source ? (
                      <Loader2Icon className="h-3 w-3 animate-spin" />
                    ) : (
                      <Trash2Icon className="h-3 w-3 text-destructive" />
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}
