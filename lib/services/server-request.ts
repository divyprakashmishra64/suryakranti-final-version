export class RequestBodyError extends Error {
  constructor(public readonly status: 400 | 408 | 413 | 415) {
    super("Invalid request body");
  }
}

export function sameOrigin(request: Request) {
  const url = new URL(request.url);
  // The Next.js listener may normalize the host when running behind the frontend.
  const host = request.headers.get("host") ?? url.host;
  return request.headers.get("origin") === `${url.protocol}//${host}`;
}

export async function readBytes(request: Request | Response, limit: number) {
  if (Number(request.headers.get("content-length")) > limit) throw new RequestBodyError(413);
  if (!request.body) throw new RequestBodyError(400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 5_000);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (timedOut) throw new RequestBodyError(408);
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new RequestBodyError(413);
      chunks.push(value);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJson(request: Request | Response, limit: number): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw new RequestBodyError(415);
  }
  const bytes = await readBytes(request, limit);
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new RequestBodyError(400);
  }
}

export function apiError(status: number) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store", ...(status === 429 ? { "Retry-After": "60" } : {}) },
  });
}

// This protects each running instance. A multi-instance deployment also needs a shared ingress limit.
export function minuteBudget(perKey: number, total: number) {
  let minute = -1;
  let used = 0;
  const keys = new Map<string, number>();
  return (key: string) => {
    const now = Math.floor(Date.now() / 60_000);
    if (minute !== now) {
      minute = now;
      used = 0;
      keys.clear();
    }
    const count = keys.get(key) ?? 0;
    if (used >= total || count >= perKey) return false;
    used++;
    keys.set(key, count + 1);
    return true;
  };
}
