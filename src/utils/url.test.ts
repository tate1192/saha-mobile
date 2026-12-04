import { describe, expect, it } from 'vitest';

import { normalizeServerUrl } from './url';

describe('normalizeServerUrl', () => {
  it('adds https when the scheme is missing', () => {
    expect(normalizeServerUrl('truncservis.com')).toBe('https://truncservis.com');
    expect(normalizeServerUrl('  truncservis.com/  ')).toBe('https://truncservis.com');
  });

  it('keeps an explicit scheme and removes trailing slashes', () => {
    expect(normalizeServerUrl('https://truncservis.com/')).toBe('https://truncservis.com');
    expect(normalizeServerUrl('HTTP://truncservis.com//')).toBe('http://truncservis.com');
    expect(normalizeServerUrl('http://10.0.0.5:8069')).toBe('http://10.0.0.5:8069');
  });

  it('returns an empty string for blank input', () => {
    expect(normalizeServerUrl('   ')).toBe('');
    expect(normalizeServerUrl('')).toBe('');
  });
});
