export function resolveCloudbaseGateway(mode: string, rawBase: string | undefined, defaultGateway: string): string {
  if (mode !== 'pages') return defaultGateway;
  const trimmed = typeof rawBase === 'string' ? rawBase.trim() : '';
  if (!trimmed) return defaultGateway;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:'
      && !parsed.username
      && !parsed.password
      && !parsed.search
      && !parsed.hash
      && (!parsed.pathname || parsed.pathname === '/')
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall through to throw below.
  }
  throw new Error('Invalid VITE_CLOUDBASE_API_BASE');
}
