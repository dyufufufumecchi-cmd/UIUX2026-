import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const MEDIA_EXT_RE = /\.(webp|png|jpe?g|avif|gif|mp4|webm|mov)$/i;

function scanProjectDetailGalleries(rootDir: string): Record<string, string[]> {
  const baseDir = path.resolve(rootDir, 'public/assets/project-details');
  const galleries: Record<string, string[]> = {};
  if (!fs.existsSync(baseDir)) {
    return galleries;
  }
  const entries = fs.readdirSync(baseDir, {withFileTypes: true});
  for (const entry of entries) {
    if (!entry.isDirectory()) {
      continue;
    }
    const key = entry.name;
    const subDir = path.join(baseDir, key);
    const files = fs
      .readdirSync(subDir, {withFileTypes: true})
      .filter((item) => item.isFile() && MEDIA_EXT_RE.test(item.name))
      .map((item) => item.name)
      .sort((a, b) => a.localeCompare(b, undefined, {numeric: true, sensitivity: 'base'}));
    galleries[key] = files.map(
      (fileName) => `/assets/project-details/${encodeURIComponent(key)}/${encodeURIComponent(fileName)}`,
    );
  }
  return galleries;
}

export default defineConfig(() => {
  return {
    plugins: [
      {
        name: 'project-detail-gallery-manifest',
        transformIndexHtml(html: string) {
          const manifest = scanProjectDetailGalleries(__dirname);
          const safeJson = JSON.stringify(manifest).replace(/</g, '\\u003c');
          return html.replace(
            /<script id="project-detail-manifest" type="application\/json">[\s\S]*?<\/script>/,
            `<script id="project-detail-manifest" type="application/json">${safeJson}</script>`,
          );
        },
      },
      {
        name: 'externalize-importmap-three',
        enforce: 'pre',
        resolveId(id: string) {
          if (id === 'three') {
            return {
              id: 'https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js',
              external: true,
            };
          }
          if (id.startsWith('three/addons/')) {
            return {
              id: `https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/${id.slice('three/addons/'.length)}`,
              external: true,
            };
          }
          return null;
        },
      },
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    build: {
      rolldownOptions: {
        external: ['three', /^three\/addons\//],
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
