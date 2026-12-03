export interface ApiEnvelope<T> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
}

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = 'ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Small typed fetch wrapper for every client → API call. */
export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const response = await fetch(url, { ...init, headers, credentials: 'same-origin' });
  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }
  if (!response.ok || payload?.ok === false) {
    const message = payload?.error?.message ?? `请求失败（HTTP ${response.status}）`;
    throw new ApiClientError(message, response.status, payload?.error?.code, payload?.error?.details);
  }
  return payload?.data as T;
}

export const swrFetcher = <T,>(url: string) => apiFetch<T>(url);

export function postJson<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'POST', body: JSON.stringify(body) });
}

export function patchJson<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'PATCH', body: JSON.stringify(body) });
}

export function putJson<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'PUT', body: JSON.stringify(body) });
}

export function deleteJson<T>(url: string, body?: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'DELETE', ...(body ? { body: JSON.stringify(body) } : {}) });
}

export function uploadFile<T>(url: string, form: FormData): Promise<T> {
  return apiFetch<T>(url, { method: 'POST', body: form });
}

/**
 * Downloads a file through fetch so errors (403/429/500) surface as toasts
 * instead of opening a broken tab. Falls back to a synthetic <a download>.
 */
export async function downloadFile(url: string, fallbackName = 'download'): Promise<{ name: string; size: number }> {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    let message = `下载失败（HTTP ${response.status}）`;
    try {
      const json = (await response.json()) as ApiEnvelope<unknown>;
      if (json?.error?.message) message = json.error.message;
    } catch {
      /* not json */
    }
    throw new ApiClientError(message, response.status);
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plainMatch = /filename="([^"]+)"/i.exec(disposition);
  const name = utf8Match ? decodeURIComponent(utf8Match[1]) : plainMatch ? plainMatch[1] : fallbackName;
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
  return { name, size: blob.size };
}
