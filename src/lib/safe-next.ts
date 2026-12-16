const SENTINEL = 'http://localhost';

export function safeNextPath(input: string | null | undefined): string {
  if (!input || !input.startsWith('/')) return '/';
  // Browsers strip tab/LF/CR before parsing, so "/\t/evil.com" would become "//evil.com".
  if (/[\u0000-\u001f\u007f\\]/.test(input)) return '/';
  let url: URL;
  try {
    url = new URL(input, SENTINEL);
  } catch {
    return '/';
  }
  if (url.origin !== SENTINEL) return '/';
  // Dot-segments normalise (e.g. "/.//evil.com" -> "//evil.com"), so check the result too.
  const result = url.pathname + url.search + url.hash;
  return result.startsWith('//') ? '/' : result;
}
