/**
 * Accepts `truncservis.com`, `https://truncservis.com/`, `HTTP://host//` and
 * returns a canonical URL: https by default, lowercase scheme, no trailing slash.
 */
export function normalizeServerUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) return '';

  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;

  return withScheme.replace(/^([a-z]+):\/\//i, (_match, scheme: string) => `${scheme.toLowerCase()}://`);
}
