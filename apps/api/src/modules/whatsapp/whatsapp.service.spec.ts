import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../config/env.js';
import { WhatsAppRejectedError, WhatsAppService } from './whatsapp.service.js';

const base = {
  DATABASE_URL: 'postgres://user:secret@localhost:5432/opelaris',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};
const cloud = {
  ...base,
  WHATSAPP_TRANSPORT: 'cloud',
  WHATSAPP_ACCESS_TOKEN: 'chave',
  WHATSAPP_PHONE_NUMBER_ID: '123',
  WHATSAPP_ALLOWED_EMAILS: ' Fred@exemplo.com ',
};
const reminder = { to: '+5511987654321', params: ['Ana', 'Linha 1\nlinha   2'] };

describe('WhatsAppService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('cloud: envia o modelo aprovado com as variáveis em uma linha', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await new WhatsAppService(loadConfig(cloud)).send(reminder);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://graph.facebook.com/v23.0/123/messages');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer chave' });
    expect(JSON.parse(init.body as string)).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '5511987654321',
      type: 'template',
      template: {
        name: 'lembrete_vencimento',
        language: { code: 'pt_BR' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'Ana' },
              { type: 'text', text: 'Linha 1 linha 2' },
            ],
          },
        ],
      },
    });
  });

  it('separa recusa (pode repetir) de falha sem certeza, sem expor o telefone', async () => {
    const service = new WhatsAppService(loadConfig(cloud));
    const answer = (status: number) =>
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            new Response(
              JSON.stringify({ error: { code: 131026, message: '5511987654321 inválido' } }),
              { status },
            ),
          ),
      );
    answer(400);
    const refused = await service.send(reminder).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(WhatsAppRejectedError);
    expect((refused as Error).message).toBe('WhatsApp respondeu 400 (código 131026)');
    answer(500);
    const unknown = await service.send(reminder).catch((error: unknown) => error);
    expect(unknown).not.toBeInstanceOf(WhatsAppRejectedError);
  });

  it('só envia para contas liberadas, nunca para demonstrações', () => {
    const service = new WhatsAppService(loadConfig(cloud));
    expect(service.isActiveFor({ email: 'fred@exemplo.com', isDemo: false })).toBe(true);
    expect(service.isActiveFor({ email: 'fred@exemplo.com', isDemo: true })).toBe(false);
    expect(service.isActiveFor({ email: 'outra@exemplo.com', isDemo: false })).toBe(false);
    const off = new WhatsAppService(loadConfig({ ...cloud, WHATSAPP_TRANSPORT: 'none' }));
    expect(off.isActiveFor({ email: 'fred@exemplo.com', isDemo: false })).toBe(false);
  });

  it('configuração: cloud exige chave, número e contas liberadas; produção recusa memory', () => {
    expect(loadConfig(base).whatsapp).toMatchObject({ transport: 'none', reminderDays: 3 });
    expect(() => loadConfig({ ...base, WHATSAPP_TRANSPORT: 'cloud' })).toThrow(
      /WHATSAPP_ACCESS_TOKEN.*WHATSAPP_PHONE_NUMBER_ID.*WHATSAPP_ALLOWED_EMAILS/,
    );
    expect(() =>
      loadConfig({
        ...base,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'none',
        WHATSAPP_TRANSPORT: 'memory',
      }),
    ).toThrow(/WHATSAPP_TRANSPORT/);
  });
});
