import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';

function loadLocalEnv(): void {
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) continue;
    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

function devApiPlugin(): Plugin {
  return {
    name: 'zapatocare-dev-api',
    configureServer(server) {
      loadLocalEnv();
      server.middlewares.use((req, _res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        if (urlPath === '/admin' || urlPath.startsWith('/admin/')) {
          req.url = '/admin.html';
        }
        next();
      });
      server.middlewares.use('/api', async (req, res, next) => {
        try {
          const mod = await server.ssrLoadModule('/api/router.ts');
          const handler = mod.default as (
            r: IncomingMessage,
            s: ServerResponse
          ) => Promise<void>;
          const reqWithOrig = req as IncomingMessage & { originalUrl?: string };
          if (reqWithOrig.originalUrl) {
            req.url = reqWithOrig.originalUrl;
          }
          await handler(req, res);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [tailwindcss(), devApiPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: path.resolve(process.cwd(), 'index.html'),
        admin: path.resolve(process.cwd(), 'admin.html'),
      },
    },
  },
});
