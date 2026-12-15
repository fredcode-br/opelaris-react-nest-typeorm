import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { BudgetAlertsBell } from '@/features/planning/components/budget-alerts';
import { useQuickAdd } from './quick-add';
import { ThemeMenu } from './theme-menu';
import { UserMenu } from './user-menu';

interface AppHeaderProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

/** Cabeçalho minimalista: ação principal, avisos, tema e conta. */
export function AppHeader({ sidebarCollapsed, onToggleSidebar }: AppHeaderProps) {
  const quickAdd = useQuickAdd();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 md:px-6">
      <div className="md:hidden">
        <Logo />
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="hidden md:inline-flex"
        onClick={onToggleSidebar}
        aria-label={sidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        aria-expanded={!sidebarCollapsed}
      >
        {sidebarCollapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
      </Button>

      <div className="ml-auto flex items-center gap-1">
        <Button className="mr-2 hidden md:inline-flex" onClick={quickAdd.open}>
          <Plus aria-hidden />
          Novo lançamento
        </Button>
        <BudgetAlertsBell />
        <ThemeMenu />
        <UserMenu />
      </div>
    </header>
  );
}
