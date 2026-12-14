import { cn } from '@/lib/cn';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  type CategoryColor,
  type CategoryIconName,
} from './category-palette';

interface CategoryIconProps {
  icon: CategoryIconName;
  color: CategoryColor;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function CategoryIcon({ icon, color, size = 'md', className }: CategoryIconProps) {
  const Icon = CATEGORY_ICONS[icon];
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        CATEGORY_COLORS[color],
        size === 'sm' && 'size-7 [&_svg]:size-3.5',
        size === 'md' && 'size-9 [&_svg]:size-4',
        size === 'lg' && 'size-11 [&_svg]:size-5',
        className,
      )}
    >
      <Icon />
    </span>
  );
}
