import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { catalog } from './src/data/catalog.ts';
import { validateCatalog } from './src/data/validate.ts';

/** Fails the build if the embedded schedule data is invalid. */
function validateData(): Plugin {
  return {
    name: 'splashtime:validate-data',
    buildStart() {
      const errors = validateCatalog(catalog);
      if (errors.length > 0) {
        this.error(`Schedule data is invalid:\n  - ${errors.join('\n  - ')}`);
      }
    },
  };
}

/**
 * Locks the production build down so the running app can't contact any other
 * site: no fetches, no third-party scripts, fonts or images.
 */
function contentSecurityPolicy(): Plugin {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
  // Static hosts that read a `_headers` file (Cloudflare Pages, Netlify) also
  // send these as real HTTP headers, which can do a few things a <meta> can't.
  const headers = [
    '/*',
    `  Content-Security-Policy: ${csp}; frame-ancestors 'none'`,
    '  Referrer-Policy: no-referrer',
    '  X-Content-Type-Options: nosniff',
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Permissions-Policy: geolocation=(self), camera=(), microphone=(), browsing-topics=()',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
  return {
    name: 'splashtime:csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
      );
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headers });
    },
  };
}

export default defineConfig({
  plugins: [preact(), validateData(), contentSecurityPolicy()],
  build: { target: 'es2022' },
});
