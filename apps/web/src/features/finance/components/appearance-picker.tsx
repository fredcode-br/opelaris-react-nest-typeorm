import { COLOR_NAMES, type ColorName, ICON_NAMES, type IconName } from '@opelaris/shared';
import { Check } from 'lucide-react';
import { CategoryIcon } from '@/components/data/category-icon';
import { cn } from '@/lib/cn';

const COLOR_LABELS: Record<ColorName, string> = {
  emerald: 'Verde',
  teal: 'Verde-azulado',
  sky: 'Azul-claro',
  blue: 'Azul',
  violet: 'Violeta',
  pink: 'Rosa',
  rose: 'Rosa-escuro',
  orange: 'Laranja',
  amber: 'Âmbar',
  slate: 'Cinza',
};

const ICON_LABELS: Record<IconName, string> = {
  house: 'Casa',
  utensils: 'Talheres',
  'shopping-cart': 'Carrinho',
  car: 'Carro',
  fuel: 'Combustível',
  bus: 'Ônibus',
  'heart-pulse': 'Saúde',
  pill: 'Remédio',
  'graduation-cap': 'Formatura',
  'book-open': 'Livro',
  'gamepad-2': 'Jogos',
  plane: 'Avião',
  'shopping-bag': 'Sacola',
  shirt: 'Roupa',
  repeat: 'Recorrente',
  landmark: 'Banco',
  percent: 'Percentual',
  receipt: 'Recibo',
  zap: 'Energia',
  droplet: 'Água',
  wifi: 'Internet',
  smartphone: 'Celular',
  dumbbell: 'Academia',
  dog: 'Pet',
  baby: 'Bebê',
  gift: 'Presente',
  briefcase: 'Trabalho',
  laptop: 'Notebook',
  store: 'Loja',
  wrench: 'Ferramenta',
  'trending-up': 'Investimento',
  'undo-2': 'Reembolso',
  wallet: 'Carteira',
  'piggy-bank': 'Cofrinho',
  'circle-ellipsis': 'Outros',
  'credit-card': 'Cartão de crédito',
  scissors: 'Tesoura',
  heart: 'Coração',
  shield: 'Escudo',
  coffee: 'Café',
  sofa: 'Sofá',
  'shopping-basket': 'Cesta',
  'flower-2': 'Flor',
  'hand-coins': 'Dinheiro na mão',
  bed: 'Cama',
  film: 'Filme',
};

interface AppearancePickerProps {
  color: ColorName;
  icon: IconName;
  onColorChange: (color: ColorName) => void;
  onIconChange: (icon: IconName) => void;
}

/** Escolha de cor e ícone por grupos de rádio acessíveis (teclado e leitor de tela). */
export function AppearancePicker({
  color,
  icon,
  onColorChange,
  onIconChange,
}: AppearancePickerProps) {
  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Cor</legend>
        <div role="radiogroup" aria-label="Cor" className="flex flex-wrap gap-2">
          {COLOR_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={color === name}
              aria-label={COLOR_LABELS[name]}
              title={COLOR_LABELS[name]}
              onClick={() => onColorChange(name)}
              className="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70"
            >
              <CategoryIcon
                icon={icon}
                color={name}
                size="md"
                className={cn(
                  color === name && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                )}
              />
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Ícone</legend>
        <div role="radiogroup" aria-label="Ícone" className="grid grid-cols-7 gap-2 sm:grid-cols-9">
          {ICON_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={icon === name}
              aria-label={ICON_LABELS[name]}
              title={ICON_LABELS[name]}
              onClick={() => onIconChange(name)}
              className="relative grid place-items-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70"
            >
              <CategoryIcon
                icon={name}
                color={icon === name ? color : 'slate'}
                className={cn(
                  icon === name && 'ring-2 ring-foreground ring-offset-2 ring-offset-background',
                )}
              />
              {icon === name && (
                <Check
                  aria-hidden
                  className="absolute -right-0.5 -bottom-0.5 size-3.5 rounded-full bg-foreground text-background"
                />
              )}
            </button>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
