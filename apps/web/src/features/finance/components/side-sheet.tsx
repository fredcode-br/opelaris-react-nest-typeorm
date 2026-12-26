import type { ReactNode } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-media-query';

interface SideSheetProps {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

/** Painel lateral no desktop e de baixo para cima no celular, com rolagem interna. */
export function SideSheet({ title, description, onClose, children, footer }: SideSheetProps) {
  const isMobile = useIsMobile();
  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={isMobile ? 'bottom' : 'right'}
        className="flex max-h-[92dvh] flex-col gap-0 rounded-t-2xl md:max-h-none md:max-w-lg md:rounded-none"
      >
        <SheetHeader className="border-b">
          <SheetTitle>{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <SheetFooter className="border-t sm:flex-row sm:justify-end">{footer}</SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  );
}
