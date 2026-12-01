import { CLIENT_SESSION_ID } from './supabase';

export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid VITE_API_BASE_URL
  }
  return '';
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  if (!headers.has('x-client-id')) {
    headers.set('x-client-id', CLIENT_SESSION_ID);
  }
  const storedGeminiKey =
    typeof window !== 'undefined' ? localStorage.getItem('laurea_gemini_api_key') || '' : '';
  if (storedGeminiKey && !headers.has('x-gemini-key')) {
    headers.set('x-gemini-key', storedGeminiKey.trim());
  }

  return fetch(apiUrl(path), {
    ...init,
    headers,
    credentials: init.credentials ?? 'omit',
  });
}
