import { normalizeServerUrl } from '@/src/utils/url';
import type { Capability, Session } from './types';

/**
 * Minimal Odoo JSON-RPC client. Only the two endpoints the login screen needs:
 * database discovery and session authentication. Job/form data still comes from
 * the mock API until `field_operation_mobile` lands on the Odoo side.
 */
const TIMEOUT_MS = 8000;

/** Every capability the app knows about; Odoo-side group mapping comes later. */
const ALL_CAPABILITIES: Capability[] = [
  'jobs.view',
  'jobs.execute',
  'forms.view',
  'forms.fill',
  'forms.sign',
  'forms.close',
  'forms.create',
  'stock.consume',
  'gps.track',
  'media.upload',
  'media.view',
];

interface JsonRpcError {
  data?: { message?: string; name?: string };
  message?: string;
}

interface JsonRpcResponse<T> {
  result?: T;
  error?: JsonRpcError;
}

interface AuthenticateResult {
  uid?: number;
  name?: string;
  username?: string;
  db?: string;
}

/**
 * Browsers cannot call another origin (Odoo sends no CORS headers), so the web
 * build talks to a same-origin reverse proxy mounted at `/odoo`. Native builds
 * hit the typed URL directly.
 */
export function apiBase(serverUrl: string): string {
  const proxied = process.env.EXPO_PUBLIC_ODOO_PROXY === 'true';
  const browser = typeof window !== 'undefined' && typeof window.location !== 'undefined';
  const target = normalizeServerUrl(serverUrl);
  if (proxied && browser) {
    // Proxy path carries the target host so the typed server actually decides
    // where the request lands: /api/odoo/<host>/web/session/authenticate.
    // nginx only forwards allowlisted hosts (see the /api/odoo/ block).
    const host = target.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    return host ? `/api/odoo/${host}` : '/odoo';
  }
  return target;
}

function friendlyError(error: JsonRpcError): string {
  const raw = error.data?.message ?? error.message ?? '';
  if (/access denied/i.test(raw)) return 'E-posta veya şifre hatalı.';
  if (/database .* not found|does not exist/i.test(raw)) return 'Veritabanı bulunamadı.';
  return raw || 'Sunucu isteği reddetti.';
}

async function rpc<T>(serverUrl: string, path: string, params: unknown): Promise<T> {
  const base = apiBase(serverUrl);
  if (!base) throw new Error('Sunucu adresi zorunlu.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params }),
      credentials: 'include',
      signal: controller.signal,
    });
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Adresi ve bağlantıyı kontrol et.');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new Error(`Sunucu ${response.status} döndü.`);
  }

  const payload = (await response.json().catch(() => null)) as JsonRpcResponse<T> | null;
  if (!payload) throw new Error('Sunucudan geçersiz yanıt geldi.');
  if (payload.error) throw new Error(friendlyError(payload.error));
  return payload.result as T;
}

/**
 * Real database list from `/web/database/list` (requires `list_db = True`).
 * Production servers usually disable it, so a refusal here is expected and the
 * caller must let the user type the database name instead of blocking.
 */
export async function listDatabases(serverUrl: string): Promise<string[]> {
  let result: unknown;
  try {
    result = await rpc<unknown>(serverUrl, '/web/database/list', {});
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : '';
    if (/şifre hatalı|Access Denied/i.test(message)) {
      throw new Error('Sunucuda veritabanı listesi kapalı; adı elle yazabilirsin.');
    }
    throw caught;
  }
  if (!Array.isArray(result)) return [];
  return result.filter((name): name is string => typeof name === 'string');
}

/** Real Odoo login via `/web/session/authenticate`. */
export async function authenticate(input: {
  serverUrl: string;
  database: string;
  email: string;
  password: string;
}): Promise<Session> {
  const result = await rpc<AuthenticateResult | null>(
    input.serverUrl,
    '/web/session/authenticate',
    { db: input.database, login: input.email, password: input.password },
  );

  if (!result || typeof result.uid !== 'number') {
    throw new Error('E-posta veya şifre hatalı.');
  }

  const database = result.db ?? input.database;
  const login = result.username ?? input.email;
  const name = result.name?.trim() || login;

  return {
    token: `odoo-${database}-${result.uid}-${Date.now()}`,
    user: { id: result.uid, name, email: login },
    tenant: {
      code: database,
      name: database,
      serverUrl: normalizeServerUrl(input.serverUrl),
      database,
    },
    capabilities: ALL_CAPABILITIES,
    // Odoo's session cookie lives a week by default.
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
  };
}
