import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_SINGLE = new Set(["health", "assessments", "weather"]);
const ALLOWED_PAIR = new Set(["stats", "live"]);
const ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

function resolveTargetPath(segments: string[]): string | null {
  if (segments.length === 1 && ALLOWED_SINGLE.has(segments[0])) {
    return `/api/${segments[0]}`;
  }
  if (
    segments.length === 2 &&
    segments[0] === "assessments" &&
    (ALLOWED_PAIR.has(segments[1]) || ID_RE.test(segments[1]))
  ) {
    return `/api/assessments/${segments[1]}`;
  }
  return null;
}

async function forward(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const targetPath = resolveTargetPath(path);
  if (!targetPath) {
    return NextResponse.json({ error: "Unknown API route" }, { status: 404 });
  }

  const backendBase = (process.env.BACKEND_URL || "http://localhost:4000").replace(/\/$/, "");
  const targetUrl = new URL(`${backendBase}${targetPath}`);

  // Forward only safe query string parameters
  for (const key of ["limit", "offset", "risk", "q", "lat", "lon", "locationName"]) {
    const val = req.nextUrl.searchParams.get(key);
    if (val !== null) targetUrl.searchParams.set(key, val);
  }

  const init: RequestInit = {
    method: req.method,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  };

  if (req.method === "POST") {
    const bodyText = await req.text();
    if (bodyText.length > 32_768) {
      return NextResponse.json({ error: "Request body too large" }, { status: 413 });
    }
    init.headers = { "Content-Type": "application/json" };
    init.body = bodyText;
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, init);
  } catch (err) {
    const timedOut =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return NextResponse.json(
      { error: timedOut ? "Backend request timed out" : "Backend service unavailable" },
      { status: timedOut ? 504 : 502 }
    );
  }

  if (upstream.status === 204) {
    return new NextResponse(null, { status: 204 });
  }

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "application/json",
    },
  });
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return forward(req, context);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return forward(req, context);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return forward(req, context);
}
