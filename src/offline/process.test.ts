import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
let failOn: string | null = null;

vi.mock('@/src/storage/local', () => ({
  getLocal: async (key: string) => store.get(key) ?? null,
  setLocal: async (key: string, value: string) => {
    if (failOn && key.endsWith(failOn)) {
      const error = new Error('QuotaExceededError');
      error.name = 'QuotaExceededError';
      throw error;
    }
    store.set(key, value);
  },
  removeLocal: async (key: string) => void store.delete(key),
  listLocalKeys: async () => [],
}));

vi.mock('@/src/offline/scope', () => ({
  getOfflineScope: () => ({ tenant: 'test', user: 1 }),
  setOfflineScope: () => undefined,
  scopePrefix: () => 'saha.test.1.',
}));

const syncedForm = (id: number, photoId: string) => ({
  id,
  name: `FOF-${id}`,
  status: 'new',
  signed: false,
  write_date: '2026-12-03T00:00:00Z',
  signatures: { customer: { signed: false }, staff: { signed: false } },
  photos: [
    {
      id: photoId,
      name: 'Fotoğraf',
      data_url: `data:image/jpeg;base64,${'A'.repeat(500_000)}`,
      created_at: '2026-12-03T00:00:00Z',
    },
  ],
});

vi.mock('@/src/api/raw', () => ({
  rawApi: {
    addFormPhoto: async (id: number, photo: { id: string }) => syncedForm(id, photo.id),
    completeForm: async (id: number) => ({ ...syncedForm(id, 'p1'), status: 'completed' }),
  },
}));

import { readBlob, saveBlob } from './blobs';
import { processOperation } from './process';

beforeEach(() => {
  store.clear();
  failOn = null;
});

describe('processOperation after a successful photo upload', () => {
  it('keeps the bytes in the blob store and out of the cache', async () => {
    await saveBlob('p1', `data:image/jpeg;base64,${'A'.repeat(10)}`);

    await processOperation({
      id: 'op-1',
      type: 'form.photo',
      formId: 55,
      photo: { id: 'p1', name: 'Fotoğraf', created_at: '2026-12-03T00:00:00Z' },
      createdAt: '2026-12-03T00:00:00Z',
    } as never);

    const cached = JSON.parse(store.get('saha.test.1.cache.form.55') ?? '{}');
    expect(cached.photos?.[0]?.data_url).toBeUndefined();
    expect(await readBlob('p1')).not.toBeNull();
  });

  it('does not turn a cache write failure into a failed operation', async () => {
    failOn = '.cache.form.55';

    await expect(
      processOperation({
        id: 'op-2',
        type: 'form.photo',
        formId: 55,
        photo: { id: 'p2', name: 'Fotoğraf', created_at: '2026-12-03T00:00:00Z' },
        createdAt: '2026-12-03T00:00:00Z',
      } as never),
    ).resolves.toBeUndefined();
  });
});
