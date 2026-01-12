/**
 * API Route: Delete Source
 * Proxies to FastAPI backend /documents/source endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function DELETE(req: NextRequest) {
  try {
    const source = req.nextUrl.searchParams.get("source");

    if (!source) {
      return NextResponse.json(
        { error: "Source parameter is required" },
        { status: 400 }
      );
    }

    const params = new URLSearchParams({ source });
    const response = await fetch(
      `${API_BASE_URL}${API_ENDPOINTS.deleteSource}?${params}`,
      { method: "DELETE" }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Delete failed" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Delete source error:", error);
    return NextResponse.json(
      { error: "Failed to connect to backend" },
      { status: 503 }
    );
  }
}
