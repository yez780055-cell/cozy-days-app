import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pwaBuild } from './scripts/pwa-build';
import { resolveCloudbaseApiBase } from './scripts/cloudbase-gateway.mjs';
import { copyStaticAssets } from './scripts/copy-static-assets';

const REVIEW_SHELL_FILES = ['index.html', 'review.css', 'review.js', 'archive-manifest.json'];

function webPublicAssets(): Plugin {
  let root: string;
  let outDir: string;
  return {
    name: 'cozy-days-web-assets',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(root, config.build.outDir);
    },
    closeBundle() {
      for (const folder of ['assets', 'icons']) {
        copyStaticAssets(resolve(root, 'public', folder), resolve(outDir, folder));
      }
      const manifest = resolve(root, 'public', 'manifest.webmanifest');
      if (existsSync(manifest)) {
        copyStaticAssets(manifest, resolve(outDir, 'manifest.webmanifest'));
      }
      const includeReviewMedia = ['1', 'true'].includes((process.env.COZY_INCLUDE_REVIEW_MEDIA || '').toLowerCase());
      const reviewSrc = resolve(root, 'public', 'review');
      const reviewDst = resolve(outDir, 'review');
      if (includeReviewMedia) {
        copyStaticAssets(reviewSrc, reviewDst);
      } else {
        mkdirSync(reviewDst, { recursive: true });
        for (const file of REVIEW_SHELL_FILES) {
          const src = resolve(reviewSrc, file);
          if (existsSync(src)) copyStaticAssets(src, resolve(reviewDst, file));
        }
      }
    },
  };
}

function reviewBuildInfo() {
  let outDir = resolve(process.cwd(), 'dist');
  return {
    name: 'review-build-info',
    apply: 'build' as const,
    configResolved(config: { build: { outDir: string }; root: string }) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const cloudflarePages = ['1', 'true'].includes((process.env.CF_PAGES || '').toLowerCase());
      const branch = process.env.CF_PAGES_BRANCH || process.env.GITHUB_REF_NAME || 'local';
      const info = {
        commit: process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || 'local',
        branch,
        mode: cloudflarePages ? (branch === 'main' ? 'production' : 'preview') : (process.env.CI ? 'ci' : 'local'),
        builtAt: new Date().toISOString(),
        previewUrl: process.env.CF_PAGES_URL || null,
      };
      const path = resolve(outDir, 'review', 'build-info.json');
      mkdirSync(resolve(outDir, 'review'), { recursive: true });
      writeFileSync(path, `${JSON.stringify(info, null, 2)}\n`);
    },
  };
}

const androidEntry: Plugin = {
  name: 'cozy-days-android',
  transformIndexHtml: {
    order: 'pre',
    handler: html => html
      .replace('src="/src/main.tsx"', 'src="/src/native/main.ts"')
      .replace(/^\s*<link rel="manifest"[^>]+>$/m, ''),
  },
};

function androidPublicAssets(): Plugin {
  let root: string;
  let outDir: string;
  return {
    name: 'cozy-days-android-assets',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(root, config.build.outDir);
    },
    closeBundle() {
      for (const folder of ['assets', 'icons']) {
        copyStaticAssets(resolve(root, 'public', folder), resolve(outDir, folder));
      }
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const cloudbaseApiBase = command === 'build'
    ? resolveCloudbaseApiBase({ mode, rawBase: process.env.VITE_CLOUDBASE_API_BASE })
    : '';
  return {
    publicDir: command === 'build' ? false : 'public',
    define: {
      'import.meta.env.VITE_CLOUDBASE_API_BASE': JSON.stringify(cloudbaseApiBase),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three') || id.includes('node_modules/@react-three')) {
              return 'three-world';
            }
          },
        },
      },
    },
    plugins: [react(), ...(mode === 'android' ? [androidEntry, androidPublicAssets()] : [webPublicAssets(), reviewBuildInfo(), pwaBuild()])],
    server: {
      host: '0.0.0.0',
      watch: process.env.COZY_E2E_NO_WATCH === '1' ? null : {
        ignored: ['**/artifacts/**', '**/test-results/**', '**/playwright-report/**'],
      },
    },
  };
});

