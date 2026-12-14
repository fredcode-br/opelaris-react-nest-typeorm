import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  type LucideIcon,
} from 'lucide-react';
import { createContext, type ReactNode, use, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import { useIsMobile } from '@/hooks/use-media-query';

interface QuickAddOption {
  id: 'expense' | 'income' | 'transfer' | 'card-purchase';
  label: string;
  description: string;
  icon: LucideIcon;
  /** Disponibilidade real: atalhos de módulos ainda não entregues aparecem como "Em breve". */
  available: boolean;
}

/** Atalhos de lançamento do RF061: receita, despesa, transferência e compra. */
const OPTIONS: QuickAddOption[] = [
  {
    id: 'expense',
    label: 'Despesa',
    description: 'Algo que você pagou ou vai pagar',
    icon: ArrowUpRight,
    available: true,
  },
  {
    id: 'income',
    label: 'Receita',
    description: 'Dinheiro que entrou ou vai entrar',
    icon: ArrowDownLeft,
    available: true,
  },
  {
    id: 'transfer',
    label: 'Transferência',
    description: 'Entre as suas contas',
    icon: ArrowLeftRight,
    available: true,
  },
  {
    id: 'card-purchase',
    label: 'Compra no cartão',
    description: 'À vista ou parcelada',
    icon: CreditCard,
    available: true,
  },
];

interface QuickAddContextValue {
  open: () => void;
}

const QuickAddContext = createContext<QuickAddContextValue | null>(null);

/** Lançamento rápido acessível de qualquer tela (botão do cabeçalho e "+" do celular). */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const isMobile = useIsMobile();
  const forms = useFinanceForms();
  const value = useMemo(() => ({ open: () => setIsOpen(true) }), []);

  return (
    <QuickAddContext value={value}>
      {children}
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetContent
          side={isMobile ? 'bottom' : 'right'}
          className="gap-0 rounded-t-2xl md:rounded-none"
        >
          <SheetHeader>
            <SheetTitle>Novo lançamento</SheetTitle>
            <SheetDescription>O que você quer registrar?</SheetDescription>
          </SheetHeader>
          <ul className="grid gap-2 px-4 pb-6">
            {OPTIONS.map(({ id, label, description, icon: Icon, available }) => (
              <li key={id}>
                <button
                  type="button"
                  disabled={!available}
                  onClick={() => {
                    setIsOpen(false);
                    if (id === 'transfer') forms.open({ kind: 'transfer-form', draft: {} });
                    else if (id === 'card-purchase')
                      forms.open({ kind: 'purchase-form', draft: {} });
                    else if (id === 'expense' || id === 'income') {
                      forms.open({ kind: 'transaction-form', draft: { type: id } });
                    }
                  }}
                  className="flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70 disabled:cursor-not-allowed disabled:hover:bg-card"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-primary">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{label}</span>
                    <span className="block text-sm text-muted-foreground">{description}</span>
                  </span>
                  {!available && <Badge variant="secondary">Em breve</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </QuickAddContext>
  );
}

// eslint-disable-next-line react-refresh/only-export-components -- hook acoplado ao provider.
export function useQuickAdd(): QuickAddContextValue {
  const context = use(QuickAddContext);
  if (!context) throw new Error('useQuickAdd deve ser usado dentro de <QuickAddProvider>.');
  return context;
}
