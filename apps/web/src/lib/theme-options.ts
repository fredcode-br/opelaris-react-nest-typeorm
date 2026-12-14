import { Monitor, Moon, Sun } from 'lucide-react';
import type { ThemePreference } from './theme';

export const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Claro', icon: Sun },
  { value: 'dark', label: 'Escuro', icon: Moon },
  { value: 'system', label: 'Automático (do sistema)', icon: Monitor },
];
