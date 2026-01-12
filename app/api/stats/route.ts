/**
 * API Route: Collection stats
 * Proxies to FastAPI backend /stats endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.stats}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Failed to get stats" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Stats error:", error);
    return NextResponse.json(
      { error: "Cannot connect to backend" },
      { status: 503 }
    );
  }
}
