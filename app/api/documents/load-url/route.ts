/**
 * API Route: Load URL
 * Proxies to FastAPI backend /documents/load-url endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { url, useChunking = true } = await req.json();

    if (!url || typeof url !== "string") {
      return NextResponse.json(
        { error: "URL is required" },
        { status: 400 }
      );
    }

    const params = new URLSearchParams({
      url,
      use_chunking: useChunking.toString(),
    });

    const response = await fetch(
      `${API_BASE_URL}${API_ENDPOINTS.loadUrl}?${params}`,
      { method: "POST" }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Load URL failed" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Load URL error:", error);
    return NextResponse.json(
      { error: "Failed to connect to backend" },
      { status: 503 }
    );
  }
}
