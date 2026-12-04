import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiBase, authenticate, listDatabases } from './odoo';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('AbortController', class {
    signal = {};
    abort() {}
  });
  delete process.env.EXPO_PUBLIC_ODOO_PROXY;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => payload };
}

describe('apiBase', () => {
  it('uses the typed server directly outside the browser', () => {
    expect(apiBase('truncservis.com')).toBe('https://truncservis.com');
  });

  it('uses the same-origin proxy on web when enabled', () => {
    process.env.EXPO_PUBLIC_ODOO_PROXY = 'true';
    vi.stubGlobal('window', { location: { href: 'https://mobil.truncservis.com/' } });
    expect(apiBase('truncservis.com')).toBe('/api/odoo/truncservis.com');
  });

  it('carries the typed host into the proxy path', () => {
    process.env.EXPO_PUBLIC_ODOO_PROXY = 'true';
    vi.stubGlobal('window', { location: { href: 'https://mobil.truncservis.com/' } });
    expect(apiBase('https://test.uzmantem.com/')).toBe('/api/odoo/test.uzmantem.com');
  });

  it('falls back to the legacy proxy when no host is typed', () => {
    process.env.EXPO_PUBLIC_ODOO_PROXY = 'true';
    vi.stubGlobal('window', { location: { href: 'https://mobil.truncservis.com/' } });
    expect(apiBase('')).toBe('/odoo');
  });
});

describe('listDatabases', () => {
  it('returns the database names from the server', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ result: ['master_v19', 'demo'] }));

    await expect(listDatabases('truncservis.com')).resolves.toEqual(['master_v19', 'demo']);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://truncservis.com/web/database/list');
    expect(JSON.parse(init.body)).toEqual({ jsonrpc: '2.0', method: 'call', params: {} });
  });

  it('drops non-string entries and survives an empty result', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ result: null }));
    await expect(listDatabases('truncservis.com')).resolves.toEqual([]);
  });

  it('surfaces a network failure instead of falling back silently', async () => {
    fetchMock.mockRejectedValue(new Error('dns'));
    await expect(listDatabases('truncservisi.com')).rejects.toThrow(
      'Sunucuya ulaşılamadı. Adresi ve bağlantıyı kontrol et.',
    );
  });

  it('passes the Odoo error message through', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: { data: { message: 'Access Denied' } } }),
    );
    await expect(listDatabases('truncservis.com')).rejects.toThrow(
      'Sunucuda veritabanı listesi kapalı; adı elle yazabilirsin.',
    );
  });
});

describe('authenticate', () => {
  it('maps the Odoo session onto the app session', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        result: { uid: 7, name: 'Ali Veli', username: 'ali@truncservis.com', db: 'master_v19' },
      }),
    );

    const session = await authenticate({
      serverUrl: 'truncservis.com',
      database: 'master_v19',
      email: 'ali@truncservis.com',
      password: 'gizli',
    });

    const [, init] = fetchMock.mock.calls[0];
    expect(fetchMock.mock.calls[0][0]).toBe('https://truncservis.com/web/session/authenticate');
    expect(JSON.parse(init.body).params).toEqual({
      db: 'master_v19',
      login: 'ali@truncservis.com',
      password: 'gizli',
    });

    expect(session.user).toEqual({ id: 7, name: 'Ali Veli', email: 'ali@truncservis.com' });
    expect(session.tenant.code).toBe('master_v19');
    expect(session.tenant.serverUrl).toBe('https://truncservis.com');
    expect(session.capabilities).toContain('forms.sign');
  });

  it('rejects a null result as bad credentials', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ result: null }));
    await expect(
      authenticate({
        serverUrl: 'truncservis.com',
        database: 'master_v19',
        email: 'x@y.com',
        password: 'yanlis',
      }),
    ).rejects.toThrow('E-posta veya şifre hatalı.');
  });
});
