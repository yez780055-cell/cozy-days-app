import { copyFileSync, lstatSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Copy public files without fs.cpSync's native recursive directory-copy path,
// which can crash on Windows when the checkout lives in a non-ASCII path.
export function copyStaticAssets(source: string, destination: string): void {
  const stat = lstatSync(source);
  if (stat.isSymbolicLink()) throw new Error(`Static assets must not contain symbolic links: ${source}`);
  if (stat.isDirectory()) {
    mkdirSync(destination, { recursive: true });
    for (const entry of readdirSync(source)) {
      copyStaticAssets(join(source, entry), join(destination, entry));
    }
  } else if (stat.isFile()) {
    copyFileSync(source, destination);
  } else {
    throw new Error(`Unsupported static asset: ${source}`);
  }
}
