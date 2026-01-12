/**
 * API Route: Health check
 * Proxies to FastAPI backend /health endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.health}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Backend health check failed" },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Health check error:", error);
    return NextResponse.json(
      {
        status: "error",
        ollama_connected: false,
        google_api_key_set: false,
        collection_document_count: 0,
        error: "Cannot connect to backend",
      },
      { status: 503 }
    );
  }
}
