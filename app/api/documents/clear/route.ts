/**
 * API Route: Delete All Documents
 * Proxies to FastAPI backend /documents/all endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextResponse } from "next/server";

export async function DELETE() {
  try {
    const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.deleteAll}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Delete all failed" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Delete all error:", error);
    return NextResponse.json(
      { error: "Failed to connect to backend" },
      { status: 503 }
    );
  }
}
