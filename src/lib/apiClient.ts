const rawApiBase = typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
  ? String(import.meta.env.VITE_API_BASE_URL).trim().replace(/\/+$/, '')
  : '';

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return rawApiBase ? `${rawApiBase}${normalizedPath}` : normalizedPath;
}

export async function apiFetchJson<T = Record<string, unknown>>(
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const url = apiUrl(path);
  const response = await fetch(url, init);
  const contentType = response.headers.get('content-type') || '';
  const rawBody = await response.text();

  if (!rawBody.trim()) {
    return {
      ok: response.ok,
      status: response.status,
      data: (response.ok
        ? {}
        : { error: `Server returned an empty response (HTTP ${response.status}).` }) as T & { error?: string },
    };
  }

  if (contentType.includes('application/json') || rawBody.trim().startsWith('{') || rawBody.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(rawBody) as T & { error?: string };
      return {
        ok: response.ok,
        status: response.status,
        data: parsed,
      };
    } catch {
      return {
        ok: false,
        status: response.status,
        data: {
          error: `Received malformed JSON from API (HTTP ${response.status}). Check server logs or Vercel /api routing.`,
        } as T & { error?: string },
      };
    }
  }

  const trimmedPreview = rawBody.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  return {
    ok: false,
    status: response.status,
    data: {
      error:
        response.status === 404
          ? 'API endpoint is unreachable (404). Make sure the backend or Vercel /api serverless route is deployed.'
          : `Server returned an unexpected non-JSON response (HTTP ${response.status}): ${trimmedPreview}`,
    } as T & { error?: string },
  };
}
