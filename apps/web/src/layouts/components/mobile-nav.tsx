import { Ellipsis, Plus } from 'lucide-react';
import { useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/cn';
import { type NavItem, PRIMARY_NAV, SETTINGS_NAV } from '../navigation';
import { useQuickAdd } from './quick-add';

const BAR_ITEMS = PRIMARY_NAV.filter((item) => item.mobile === 'bar');
const MORE_ITEMS = [...PRIMARY_NAV.filter((item) => item.mobile === 'more'), SETTINGS_NAV];

const itemClass =
  'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70';

function BarLink({ item }: { item: NavItem }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) => cn(itemClass, isActive && 'text-primary')}
    >
      <Icon aria-hidden className="size-5" />
      {item.label}
    </NavLink>
  );
}

/**
 * Navegação inferior do celular: alcance do polegar, botão central de lançamento
 * e menu "Mais" para as áreas menos frequentes.
 */
export function MobileNav() {
  const quickAdd = useQuickAdd();
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const moreActive = MORE_ITEMS.some((item) => pathname.startsWith(item.to));
  const [first, second, third] = BAR_ITEMS;

  return (
    <>
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        <div className="mx-auto flex max-w-lg items-stretch gap-1 px-2 py-1">
          {first && <BarLink item={first} />}
          {second && <BarLink item={second} />}
          <div className="flex flex-1 items-center justify-center">
            <button
              type="button"
              onClick={quickAdd.open}
              aria-label="Novo lançamento"
              className="-mt-6 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-md outline-none ring-4 ring-background transition-transform active:scale-95 focus-visible:ring-ring/70"
            >
              <Plus aria-hidden className="size-6" />
            </button>
          </div>
          {third && <BarLink item={third} />}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={cn(itemClass, moreActive && 'text-primary')}
          >
            <Ellipsis aria-hidden className="size-5" />
            Mais
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="rounded-t-2xl">
          <SheetHeader>
            <SheetTitle>Mais opções</SheetTitle>
            <SheetDescription className="sr-only">Outras áreas do Opelaris</SheetDescription>
          </SheetHeader>
          <ul className="grid gap-1 px-4 pb-6">
            {MORE_ITEMS.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-12 items-center gap-3 rounded-lg px-3 font-medium outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70',
                      isActive && 'bg-accent text-primary',
                    )
                  }
                >
                  <Icon aria-hidden className="size-5" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
