import { useEffect, useState } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from './tooltip';

/** Tempo com o mouse sobre o texto antes de mostrar, igual ao das outras dicas da interface. */
const DELAY_MS = 300;
const MULTILINE = '[class*="line-clamp-"]:not([data-slot="select-trigger"])';
const TRUNCATED = `.truncate, ${MULTILINE}, [data-slot="select-value"]`;
const COMBOBOX = 'button[role="combobox"]';

/** Em uma linha só, conta apenas a largura: a altura das letras pode passar da caixa sem corte. */
const isCut = (element: Element) =>
  element.scrollWidth > element.clientWidth ||
  (element.matches(MULTILINE) && element.scrollHeight > element.clientHeight);

/** Elemento cujo texto está cortado sob o mouse, se houver. */
function findCutElement(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  // Campo de seleção: o valor ignora o mouse e pode ter partes ("Principal › Subcategoria").
  // Com qualquer uma cortada, mostra o valor inteiro.
  const combobox = target.closest(COMBOBOX);
  if (combobox) return [...combobox.querySelectorAll(TRUNCATED)].some(isCut) ? combobox : null;
  const element = target.closest(TRUNCATED);
  return element && isCut(element) ? element : null;
}

interface CutText {
  text: string;
  rect: DOMRect;
}

/**
 * Mostra o texto completo quando o mouse para sobre um texto cortado com reticências.
 * Montado uma vez no app: vale para todo elemento com `truncate` ou `line-clamp-*`, sem mudar as
 * telas. Leitores de tela não precisam dele, porque o texto completo já está na página.
 */
export function TruncatedTextTooltip() {
  const [cut, setCut] = useState<CutText | null>(null);

  useEffect(() => {
    let current: Element | null = null;
    let timer: number | undefined;

    const close = () => {
      window.clearTimeout(timer);
      setCut(null);
    };
    const reset = () => {
      close();
      current = null;
    };
    const onPointerOver = (event: PointerEvent) => {
      const element = event.pointerType === 'mouse' ? findCutElement(event.target) : null;
      if (element && element === current) return;
      reset();
      if (!element) return;
      current = element;
      timer = window.setTimeout(() => {
        const text = element.textContent.trim();
        if (element.isConnected && text) setCut({ text, rect: element.getBoundingClientRect() });
      }, DELAY_MS);
    };
    // Depois de rolar, o mouse pode continuar no mesmo elemento, sem um novo `pointerover`.
    const onPointerMove = (event: PointerEvent) => {
      if (!current) onPointerOver(event);
    };

    const controller = new AbortController();
    // Captura: vale também onde o evento não sobe até o documento.
    const options = { capture: true, passive: true, signal: controller.signal };
    document.addEventListener('pointerover', onPointerOver, options);
    document.addEventListener('pointermove', onPointerMove, options);
    // Clique e teclado fecham até o mouse sair do texto.
    document.addEventListener('pointerdown', close, options);
    document.addEventListener('keydown', close, options);
    document.addEventListener('scroll', reset, options);
    window.addEventListener('resize', reset, options);
    document.documentElement.addEventListener('pointerleave', reset, {
      signal: controller.signal,
    });
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  if (!cut) return null;
  const { top, left, width, height } = cut.rect;
  return (
    <Tooltip open onOpenChange={(open) => !open && setCut(null)}>
      <TooltipTrigger asChild>
        <span
          aria-hidden
          className="pointer-events-none fixed"
          style={{ top, left, width, height }}
        />
      </TooltipTrigger>
      <TooltipContent
        collisionPadding={8}
        className="max-w-[min(24rem,calc(100vw-1rem))] wrap-anywhere"
      >
        {cut.text}
      </TooltipContent>
    </Tooltip>
  );
}
