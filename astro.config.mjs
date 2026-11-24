// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';

const buildDate = new Date().toISOString();

export default defineConfig({
  site: 'https://3d7tech.com',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    assets: 'assets',
  },
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.includes('/404'),
      // lastmod is the build date: every deploy rebuilds the whole site from main.
      serialize: (item) => ({ ...item, lastmod: buildDate }),
    }),
  ],
  vite: {
    build: {
      // Mermaid is loaded on demand from the AI plan page only.
      chunkSizeWarningLimit: 2500,
    },
  },
});
