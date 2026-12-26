import type { FinanceSheet } from './finance-forms-context';
import { InvoiceDetailSheet } from './invoice-panel';
import { PersonDetailSheet } from './person-detail-sheet';
import { PurchaseDetailSheet } from './purchase-detail-sheet';
import { PurchaseFormSheet } from './purchase-form-sheet';
import { RecurrenceDetailSheet } from './recurrence-detail-sheet';
import { RecurrenceFormSheet } from './recurrence-form-sheet';
import { TransactionDetailSheet } from './transaction-detail-sheet';
import { TransactionFormSheet } from './transaction-form-sheet';
import { TransferDetailSheet } from './transfer-detail-sheet';
import { TransferFormSheet } from './transfer-form-sheet';

interface FinanceSheetsProps {
  sheet: FinanceSheet;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}

export default function FinanceSheets({ sheet, onClose, onOpen }: FinanceSheetsProps) {
  switch (sheet.kind) {
    case 'transaction-form':
      return (
        <TransactionFormSheet
          key={JSON.stringify(sheet.draft)}
          draft={sheet.draft}
          onClose={onClose}
          onOpen={onOpen}
        />
      );
    case 'transaction-edit':
      return (
        <TransactionFormSheet
          key={sheet.transaction.id}
          editing={sheet.transaction}
          onClose={onClose}
          onOpen={onOpen}
        />
      );
    case 'transaction-detail':
      return <TransactionDetailSheet id={sheet.id} onClose={onClose} onOpen={onOpen} />;
    case 'transfer-form':
      return (
        <TransferFormSheet
          key={JSON.stringify(sheet.draft)}
          draft={sheet.draft}
          onClose={onClose}
        />
      );
    case 'transfer-edit':
      return (
        <TransferFormSheet key={sheet.transfer.id} editing={sheet.transfer} onClose={onClose} />
      );
    case 'transfer-detail':
      return <TransferDetailSheet id={sheet.id} onClose={onClose} onOpen={onOpen} />;
    case 'purchase-form':
      return (
        <PurchaseFormSheet
          key={JSON.stringify(sheet.draft)}
          draft={sheet.draft}
          onClose={onClose}
          onOpen={onOpen}
        />
      );
    case 'purchase-edit':
      return (
        <PurchaseFormSheet
          key={sheet.purchase.id}
          editing={sheet.purchase}
          onClose={onClose}
          onOpen={onOpen}
        />
      );
    case 'purchase-detail':
      return <PurchaseDetailSheet key={sheet.id} id={sheet.id} onClose={onClose} onOpen={onOpen} />;
    case 'recurrence-form':
      return (
        <RecurrenceFormSheet
          key={JSON.stringify(sheet.draft)}
          draft={sheet.draft}
          onClose={onClose}
          onOpen={onOpen}
        />
      );
    case 'recurrence-edit':
      return (
        <RecurrenceFormSheet
          key={sheet.recurrence.id}
          editing={sheet.recurrence}
          onClose={onClose}
          onOpen={onOpen}
        />
      );
    case 'recurrence-detail':
      return (
        <RecurrenceDetailSheet key={sheet.id} id={sheet.id} onClose={onClose} onOpen={onOpen} />
      );
    case 'person-detail':
      return <PersonDetailSheet key={sheet.id} id={sheet.id} onClose={onClose} onOpen={onOpen} />;
    case 'invoice-detail':
      return <InvoiceDetailSheet key={sheet.id} id={sheet.id} onClose={onClose} onOpen={onOpen} />;
  }
}
