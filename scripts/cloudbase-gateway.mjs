export function parseHttpsOrigin(raw) {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed) return '';
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid VITE_CLOUDBASE_API_BASE: must be a valid HTTPS origin');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Invalid VITE_CLOUDBASE_API_BASE: protocol must be https:');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Invalid VITE_CLOUDBASE_API_BASE: credentials are not allowed');
  }
  if (parsed.search || parsed.hash) {
    throw new Error('Invalid VITE_CLOUDBASE_API_BASE: query and fragment are not allowed');
  }
  if (parsed.pathname && parsed.pathname !== '/') {
    throw new Error('Invalid VITE_CLOUDBASE_API_BASE: path suffix is not allowed');
  }
  return parsed.origin;
}

/**
 * Only explicit `pages` builds may opt into a custom HTTPS proxy origin.
 * Default Web, dev/preview, and Android builds always ignore the variable and use the direct gateway.
 */
export function resolveCloudbaseApiBase({ mode, rawBase }) {
  if (mode !== 'pages') return '';
  return parseHttpsOrigin(rawBase);
}
