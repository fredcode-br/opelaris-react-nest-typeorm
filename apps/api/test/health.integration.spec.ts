import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from './support/create-test-app.js';

describe('Fundação da API (integração com PostgreSQL)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health responde 200 com o banco disponível', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'up' });
    expect(Date.parse(response.body.timestamp as string)).not.toBeNaN();
  });

  it('as migrations criaram as extensões citext e pg_trgm', async () => {
    const rows: { extname: string }[] = await app
      .get(DataSource)
      .query(
        `SELECT extname FROM pg_extension WHERE extname IN ('citext', 'pg_trgm') ORDER BY extname`,
      );
    expect(rows.map((row) => row.extname)).toEqual(['citext', 'pg_trgm']);
  });

  it('rota inexistente devolve 404 no formato padrão, em pt-BR', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/nao-existe').expect(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'Recurso não encontrado.' },
    });
  });

  it('aplica cabeçalhos de segurança e esconde a tecnologia do servidor', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-request-id']).toBeDefined();
  });

  it('libera CORS apenas para origens configuradas', async () => {
    const allowed = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    const blocked = await request(app.getHttpServer())
      .get('/api/v1/health')
      .set('Origin', 'https://site-malicioso.example');
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rejeita corpos JSON acima do limite', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ data: 'x'.repeat(200 * 1024) }));
    expect(response.status).toBe(413);
    expect(response.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('publica a documentação OpenAPI em /api/docs', async () => {
    const response = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(response.body.info.title).toBe('Opelaris API');
    expect(response.body.paths).toHaveProperty('/api/v1/health');
  });
});
