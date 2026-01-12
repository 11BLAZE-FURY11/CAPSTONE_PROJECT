/**
 * API Route: List Sources
 * Proxies to FastAPI backend /documents/sources endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.listSources}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Failed to list sources" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("List sources error:", error);
    return NextResponse.json(
      { error: "Cannot connect to backend" },
      { status: 503 }
    );
  }
}
