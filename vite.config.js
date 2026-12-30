import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              // All locales' messages ship together and would exceed the 500 kB chunk warning.
              codeSplitting: {
                groups: [{ name: 'messages', test: /virtual:paraglide/, maxSize: 400_000 }]
              }
            }
          }
        }
      }
    },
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
        }
      }),
      paraglideVitePlugin({
        project: './i18n/project.inlang',
        outdir: './src/lib/paraglide'
      })
    ]
  };
});
