import {
  ArrowLeftRight,
  ChartPie,
  CreditCard,
  House,
  Landmark,
  type LucideIcon,
  Settings,
  Tags,
  Target,
  Users,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Onde aparece no celular: barra inferior ou menu "Mais". */
  mobile: 'bar' | 'more';
}

/** Navegação principal, em ordem de frequência de uso. */
export const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: 'Início', icon: House, mobile: 'bar' },
  { to: '/movimentacoes', label: 'Movimentações', icon: ArrowLeftRight, mobile: 'bar' },
  { to: '/contas', label: 'Contas', icon: Landmark, mobile: 'more' },
  { to: '/categorias', label: 'Categorias', icon: Tags, mobile: 'more' },
  { to: '/cartoes', label: 'Cartões', icon: CreditCard, mobile: 'more' },
  { to: '/pessoas', label: 'Pessoas', icon: Users, mobile: 'more' },
  { to: '/gastos', label: 'Gastos por categoria', icon: ChartPie, mobile: 'more' },
  { to: '/planejamento', label: 'Planejamento', icon: Target, mobile: 'bar' },
];

export const SETTINGS_NAV: NavItem = {
  to: '/configuracoes',
  label: 'Configurações',
  icon: Settings,
  mobile: 'more',
};
