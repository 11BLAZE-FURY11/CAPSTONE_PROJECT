/**
 * API Route: Similarity Search
 * Proxies to FastAPI backend /search endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const query = searchParams.get("query");
    const k = searchParams.get("k") || "5";

    if (!query) {
      return NextResponse.json(
        { error: "Query parameter is required" },
        { status: 400 }
      );
    }

    const params = new URLSearchParams({ query, k });
    const response = await fetch(
      `${API_BASE_URL}${API_ENDPOINTS.search}?${params}`,
      { method: "POST" }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Search failed" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json(
      { error: "Failed to connect to backend" },
      { status: 503 }
    );
  }
}
