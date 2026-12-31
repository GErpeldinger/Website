import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import symfony from 'vite-plugin-symfony';

// Run from the repository root; the root is explicit so the config works wherever the file lives.
export default defineConfig({
    root: fileURLToPath(new URL('../..', import.meta.url)),
    base: '/build/',
    plugins: [symfony()],
    build: {
        // Where the plugin writes entrypoints.json and manifest.json for pentatrion/vite-bundle.
        outDir: 'public/build',
        emptyOutDir: true,
        // Never a data: URI: the CSP's img-src and font-src allow only 'self'.
        assetsInlineLimit: 0,
        // The notices of the bundled packages; the default path is under .vite/, which Caddy hides.
        license: { fileName: 'licenses.md' },
        rolldownOptions: {
            input: {
                app: './assets/app.ts',
                // The error pages' stylesheet: they have no script.
                errors: './assets/errors.css',
                // What the page of a sent message adds: the monkey, without the game.
                sent: './assets/sent.css',
            },
        },
    },
    server: {
        // Reached through FrankenPHP (Caddy proxies /build/ here), never directly from the browser.
        host: true,
        port: 5173,
        strictPort: true,
        allowedHosts: ['vite'],
        // The root is the whole repository, and the proxy is reachable from the network: serve
        // the sources and the packages only, never composer.json, vendor/, .claude/ or secrets.
        // And the monkey's workbench, on /build/design/monkey/index.html.
        fs: { allow: ['assets', 'design', 'node_modules'] },
        watch: {
            ignored: [
                '**/.cache/**',
                '**/vendor/**',
                '**/var/**',
                '**/public/**',
            ],
        },
        // The page's own origin: the plugin writes it into entrypoints.json, so the tags and the
        // HMR websocket go through Caddy, on https, with no mixed content.
        origin: process.env.VITE_DEV_ORIGIN,
    },
});
