import { HttpStatus, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { describe, expect, it } from 'vitest';
import { AppException } from '../exceptions/app.exception.js';
import { toErrorResponse } from './error-response.js';

describe('toErrorResponse', () => {
  it('preserva código, mensagem e detalhes de AppException', () => {
    const exception = new AppException(
      'CATEGORY_DUPLICATED',
      'Já existe uma categoria com esse nome.',
      HttpStatus.CONFLICT,
      [{ path: 'name', message: 'Nome repetido.' }],
    );
    expect(toErrorResponse(exception)).toEqual({
      status: 409,
      body: {
        error: {
          code: 'CATEGORY_DUPLICATED',
          message: 'Já existe uma categoria com esse nome.',
          details: [{ path: 'name', message: 'Nome repetido.' }],
        },
      },
    });
  });

  it('troca mensagens técnicas do framework por mensagens em pt-BR', () => {
    const result = toErrorResponse(new NotFoundException('Cannot GET /api/v1/secret-table'));
    expect(result.status).toBe(404);
    expect(result.body.error).toEqual({ code: 'NOT_FOUND', message: 'Recurso não encontrado.' });
  });

  it('padroniza o limite de requisições (429)', () => {
    const result = toErrorResponse(new ThrottlerException());
    expect(result.status).toBe(429);
    expect(result.body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('trata erros de cliente vindos de middlewares do Express (http-errors)', () => {
    const tooLarge = Object.assign(new Error('request entity too large'), {
      status: 413,
      expose: true,
    });
    expect(toErrorResponse(tooLarge)).toEqual({
      status: 413,
      body: {
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Os dados enviados são grandes demais.' },
      },
    });
  });

  it('nunca expõe detalhes de erros inesperados', () => {
    const result = toErrorResponse(new Error('duplicate key value violates "users_email_key"'));
    expect(result.status).toBe(500);
    expect(JSON.stringify(result.body)).not.toContain('users_email_key');
    expect(result.body.error.code).toBe('INTERNAL_ERROR');
  });
});
