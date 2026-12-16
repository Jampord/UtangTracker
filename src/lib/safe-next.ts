export function safeNextPath(input: string | null | undefined): string {
  if (!input || !input.startsWith('/')) return '/';
  if (input.startsWith('//') || input.startsWith('/\\')) return '/';
  return input;
}
