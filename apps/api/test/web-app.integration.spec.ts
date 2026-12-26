import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './support/create-test-app.js';

describe('App web servido pela API (produção)', () => {
  let app: NestExpressApplication;
  let dist: string;

  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), 'opelaris-web-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<title>Opelaris</title><script>tema()</script>');
    writeFileSync(join(dist, 'assets', 'app-abc.js'), 'export {};');
    process.env.WEB_DIST_DIR = dist;
    app = await createTestApp();
  });

  afterAll(async () => {
    delete process.env.WEB_DIST_DIR;
    await app.close();
    rmSync(dist, { recursive: true, force: true });
  });

  it.each(['/', '/entrar', '/cartoes/123'])('entrega o index.html em %s', async (path) => {
    const response = await request(app.getHttpServer())
      .get(path)
      .set('Accept', 'text/html')
      .expect(200);
    expect(response.text).toContain('<title>Opelaris</title>');
    expect(response.headers['cache-control']).toBe('no-cache');
    expect(response.headers['content-security-policy']).toMatch(
      /script-src 'self' 'sha256-[A-Za-z0-9+/=]+'/,
    );
  });

  it('guarda em cache permanente só os arquivos com hash no nome', async () => {
    const response = await request(app.getHttpServer()).get('/assets/app-abc.js').expect(200);
    expect(response.headers['cache-control']).toContain('immutable');
  });

  it('mantém o 404 padrão da API, sem devolver a página', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/v1/nao-existe')
      .set('Accept', 'text/html')
      .expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('responde 404 para arquivo inexistente, sem devolver a página', async () => {
    const response = await request(app.getHttpServer())
      .get('/assets/nao-existe.js')
      .set('Accept', 'text/html')
      .expect(404);
    expect(response.text).not.toContain('<title>Opelaris</title>');
  });
});
