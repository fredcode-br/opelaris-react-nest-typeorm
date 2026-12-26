import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config/env.js';
import { MailService } from './mail.service.js';

const base = {
  DATABASE_URL: 'postgres://user:secret@localhost:5432/opelaris',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  MAIL_FROM: 'Opelaris <oi@exemplo.com>',
};
const message = { to: 'ana@exemplo.com', subject: 'Oi', text: 'Oi', html: '<p>Oi</p>' };

describe('MailService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('resend: envia pela API HTTPS com a chave e o remetente', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const config = loadConfig({ ...base, MAIL_TRANSPORT: 'resend', RESEND_API_KEY: 'chave' });
    await new MailService(config).send(message);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer chave' });
    expect(JSON.parse(init.body as string)).toEqual({ from: base.MAIL_FROM, ...message });
  });

  it('resend: falha sem expor o destinatário', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('ana@exemplo.com recusado', { status: 403 })),
    );
    const config = loadConfig({ ...base, MAIL_TRANSPORT: 'resend', RESEND_API_KEY: 'chave' });
    await expect(new MailService(config).send(message)).rejects.toThrow('Resend respondeu 403');
  });

  it('none: não envia nem guarda nada', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const service = new MailService(loadConfig({ ...base, MAIL_TRANSPORT: 'none' }));
    await service.send(message);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(service.sent).toEqual([]);
  });
});
