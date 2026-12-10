import { API_URL } from './config';

/**
 * Thin fetch wrapper for the Lulumba API.
 * - access token lives in memory only (the refresh token is an HttpOnly cookie the browser handles)
 * - a 401 triggers one silent POST /auth/refresh, then the request is retried
 * - every success response is { success, message, data, meta }; this returns { data, meta }
 */
let accessToken = null;
let refreshing = null;
let onAuthLost = () => {};

export const setAuthLostHandler = (fn) => (onAuthLost = fn);
export const setAccessToken = (t) => (accessToken = t);
export const hasToken = () => !!accessToken;

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message || `Request failed (${status})`);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parse(res) {
  if (res.status === 204) return { data: null, meta: null };
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* no body */
  }
  if (!res.ok) {
    const detail = body?.error?.details?.[0]?.message;
    throw new ApiError(res.status, body?.error?.code, detail || body?.message || res.statusText, body?.error?.details);
  }
  return { data: body?.data ?? null, meta: body?.meta ?? null, message: body?.message };
}

/** Exchanges the refresh cookie for a new access token (single flight). Throws on 401/403. */
export function refreshAccessToken() {
  refreshing ??= fetch(`${API_URL}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-Protection': '1' },
    signal: AbortSignal.timeout(10000), // never leave the app on a spinner if the API is slow
  })
    .then(parse)
    .then(({ data }) => {
      accessToken = data.accessToken;
      return accessToken;
    })
    .finally(() => (refreshing = null));
  return refreshing;
}

export function clearToken() {
  accessToken = null;
}

const qs = (query) => {
  const p = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && p.set(k, v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export async function request(path, { method = 'GET', query, body, credentials, retry = true } = {}) {
  const headers = { Accept: 'application/json' };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (credentials) headers['X-CSRF-Protection'] = '1';
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_URL}${path}${qs(query)}`, {
    method,
    headers,
    credentials,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 401 && retry) {
    const hadToken = !!accessToken;
    try {
      await refreshAccessToken();
    } catch {
      accessToken = null;
      if (hadToken) onAuthLost();
      throw new ApiError(401, 'UNAUTHORIZED', hadToken ? 'Your session has expired. Please sign in again.' : 'Please sign in to see this.');
    }
    return request(path, { method, query, body, credentials, retry: false });
  }
  return parse(res);
}

/** Multipart upload with progress (fetch cannot report upload progress, XHR can). */
export async function upload(path, formData, onProgress, retry = true) {
  if (!accessToken) await refreshAccessToken();
  const send = () =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_URL}${path}`);
      xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
      xhr.onerror = () => reject(new ApiError(0, 'NETWORK', 'Network error while uploading'));
      xhr.onload = () => {
        let body = null;
        try {
          body = JSON.parse(xhr.responseText);
        } catch {
          /* no body */
        }
        if (xhr.status >= 200 && xhr.status < 300) return resolve({ data: body?.data, meta: body?.meta });
        const detail = body?.error?.details?.[0]?.message;
        reject(new ApiError(xhr.status, body?.error?.code, detail || body?.message || xhr.statusText, body?.error?.details));
      };
      xhr.send(formData);
    });
  try {
    return await send();
  } catch (e) {
    if (e.status === 401 && retry) {
      await refreshAccessToken();
      return upload(path, formData, onProgress, false);
    }
    throw e;
  }
}

/** Field errors from an API error: { firstName: 'firstName should not be empty', ... } */
export function fieldErrors(error) {
  const out = {};
  (error?.details || []).forEach((d) => {
    const field = d.field || /^(\w+) /.exec(d.message || '')?.[1];
    if (field && !out[field]) out[field] = d.message;
  });
  return out;
}
