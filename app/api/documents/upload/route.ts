/**
 * API Route: Document Upload
 * Proxies to FastAPI backend /documents/upload endpoint
 */

import { API_BASE_URL, API_ENDPOINTS } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const useChunking = req.nextUrl.searchParams.get("use_chunking") !== "false";

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "File is required" },
        { status: 400 }
      );
    }

    const backendFormData = new FormData();
    backendFormData.append("file", file);

    const params = new URLSearchParams({
      use_chunking: useChunking.toString(),
    });

    const response = await fetch(
      `${API_BASE_URL}${API_ENDPOINTS.uploadDocument}?${params}`,
      {
        method: "POST",
        body: backendFormData,
      }
    );

    if (!response.ok) {
      const error = await response.json().catch(() => ({ detail: "Upload failed" }));
      return NextResponse.json(
        { error: error.detail },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to connect to backend" },
      { status: 503 }
    );
  }
}
