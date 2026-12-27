import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import vercel from './vercel.json' with { type: 'json' };
// @ts-expect-error plain JavaScript, see api/
import * as c from './api/c.js';
// @ts-expect-error plain JavaScript, see api/
import * as card from './api/card.js';

// The proving library uses threads, and browsers only allow those on a page with these two headers.
const isolate = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

/** Runs the two functions in api/ the way Vercel does, so that short links work on localhost too. */
const api = async (req: IncomingMessage, res: ServerResponse, next: Connect.NextFunction) => {
  const handlers = req.url?.startsWith('/api/card') ? card : req.url?.startsWith('/c/') ? c : null;
  if (!handlers) return next();
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const answer: Response = await handlers[req.method!](new Request(`http://${req.headers.host}${req.url}`, { method: req.method, body: chunks.length ? Buffer.concat(chunks) : undefined }));
  res.writeHead(answer.status, { ...Object.fromEntries(answer.headers), ...isolate });
  res.end(await answer.text());
};

// Apps that show a preview of a link want the full address of its picture. Vercel names the site while it builds.
const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  plugins: [
    react(),
    { name: 'api', configureServer: (s) => void s.middlewares.use(api), configurePreviewServer: (s) => void s.middlewares.use(api) },
    { name: 'og', transformIndexHtml: (html) => (site ? html.replace('"/og/', `"https://${site}/og/`) : html) },
  ],
  server: { headers: isolate },
  preview: { headers: Object.fromEntries(vercel.headers[0].headers.map(({ key, value }) => [key, value])) }, // as on the live site
  optimizeDeps: { exclude: ['@aztec-foundation/bb.js', '@noir-lang/noir_js', '@noir-lang/acvm_js', '@noir-lang/noirc_abi'] },
  build: { target: 'esnext' },
  worker: { format: 'es' },
});
