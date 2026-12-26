import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

const INDEX_FILE = 'index.html';
const ASSETS_PREFIX = '/assets/';

/** Hashes CSP dos scripts embutidos no index.html, calculados do próprio build. */
export function inlineScriptHashes(distDir: string): string[] {
  const html = readFileSync(join(resolve(distDir), INDEX_FILE), 'utf8');
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, script = '']) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`,
  );
}

/**
 * Serve o build do app web na mesma origem da API (produção). Rotas do React recebem o
 * index.html; /api segue para o NestJS e arquivos inexistentes respondem 404.
 */
export function serveWebApp(app: NestExpressApplication, distDir: string): void {
  const root = resolve(distDir);

  app.useStaticAssets(root, {
    index: false,
    setHeaders: (res: Response, path: string) => {
      // Arquivos de /assets têm hash no nome: nunca mudam de conteúdo.
      const immutable = path.startsWith(join(root, ASSETS_PREFIX));
      res.setHeader(
        'Cache-Control',
        immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      );
    },
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPage =
      (req.method === 'GET' || req.method === 'HEAD') &&
      req.path !== '/api' &&
      !req.path.startsWith('/api/') &&
      !req.path.startsWith(ASSETS_PREFIX) &&
      req.accepts(['json', 'html']) === 'html';
    if (!isPage) return next();
    res.sendFile(INDEX_FILE, { root, headers: { 'Cache-Control': 'no-cache' } });
  });
}
