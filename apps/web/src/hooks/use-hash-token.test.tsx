import { act, render, screen } from '@testing-library/react';
import { Suspense, use } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useHashToken } from './use-hash-token';

const TOKEN = 'a'.repeat(43);

afterEach(() => window.history.replaceState(null, '', '/'));

describe('useHashToken', () => {
  it('mantém o token quando o React refaz a primeira renderização, e limpa o endereço', async () => {
    window.history.replaceState(null, '', `/confirmar-email#token=${TOKEN}`);
    let finish = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    function Probe() {
      const token = useHashToken();
      use(pending); // Suspende: esta renderização é descartada e refeita depois.
      return <p>{token ?? 'sem token'}</p>;
    }
    await act(async () => {
      render(
        <Suspense fallback={null}>
          <Probe />
        </Suspense>,
      );
      await Promise.resolve();
    });
    await act(async () => {
      finish();
      await pending;
    });
    expect(await screen.findByText(TOKEN)).toBeInTheDocument();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/confirmar-email');
  });

  it('ignora um token malformado', () => {
    window.history.replaceState(null, '', '/confirmar-email#token=curto');
    function Probe() {
      return <p>{useHashToken() ?? 'sem token'}</p>;
    }
    render(<Probe />);
    expect(screen.getByText('sem token')).toBeInTheDocument();
  });
});
