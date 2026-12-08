import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      tailwindcss(),
      sveltekit({
        adapter: adapter({
          out: 'build',
          precompress: process.env.NODE_ENV === 'production',
          envPrefix: ''
        }),
        paths: {
          base: /** @type {'' | `/${string}`} */ (process.env.BASE_URL || '')
        },
        csrf: {
          trustedOrigins: ['*']
        },
        alias: {
          $lib: './src/lib',
          $ui: './src/lib/components/ui',
          $appui: './src/lib/components/app',
          $layout: './src/lib/components/layout',
          $feature: './src/lib/components/feature',
          $stores: './src/lib/stores',
          $services: './src/lib/services',
          $helper: './src/lib/helper',
          $dashboard: './src/lib/components/dashboard',
          $server: './src/server'
        }
      }),
      paraglideVitePlugin({
        project: './i18n/project.inlang',
        outdir: './src/lib/paraglide'
      })
    ]
  };
});
