import { HttpStatus } from '@nestjs/common';
import { formatBRL } from '@opelaris/shared';
import { AppException } from '../../common/exceptions/app.exception.js';

const field = (path: string | undefined, message: string) =>
  path ? [{ path, message }] : undefined;

const brDate = (iso: string) => iso.split('-').reverse().join('/');

/** Erros do núcleo financeiro, com mensagens em pt-BR prontas para o usuário. */
export const FinanceErrors = {
  notFound: (what: string) =>
    new AppException('NOT_FOUND', `${what} não encontrada.`, HttpStatus.NOT_FOUND),
  notFoundMasculine: (what: string) =>
    new AppException('NOT_FOUND', `${what} não encontrado.`, HttpStatus.NOT_FOUND),
  versionConflict: () =>
    new AppException(
      'VERSION_CONFLICT',
      'Este registro foi alterado em outra tela. Recarregue e tente de novo.',
      HttpStatus.CONFLICT,
    ),

  accountNameInUse: () =>
    new AppException(
      'NAME_IN_USE',
      'Já existe uma conta ativa com este nome.',
      HttpStatus.CONFLICT,
      [{ path: 'name', message: 'Já existe uma conta ativa com este nome.' }],
    ),
  accountArchived: (name: string, path?: string) =>
    new AppException(
      'ACCOUNT_ARCHIVED',
      `A conta "${name}" está arquivada. Reative-a para registrar novos lançamentos.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      field(path, 'Conta arquivada.'),
    ),
  accountHasMovements: () =>
    new AppException(
      'ACCOUNT_HAS_MOVEMENTS',
      'Esta conta tem movimentações e não pode ser excluída. Você pode arquivá-la.',
      HttpStatus.CONFLICT,
    ),

  categoryNameInUse: () =>
    new AppException(
      'NAME_IN_USE',
      'Já existe uma categoria com este nome neste tipo e nível.',
      HttpStatus.CONFLICT,
      [{ path: 'name', message: 'Já existe uma categoria com este nome.' }],
    ),
  categoryTypeMismatch: (path = 'categoryId') =>
    new AppException(
      'CATEGORY_TYPE_MISMATCH',
      'A categoria escolhida não é do mesmo tipo (receita ou despesa).',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path, message: 'Escolha uma categoria do mesmo tipo.' }],
    ),
  categoryArchived: (path = 'categoryId') =>
    new AppException(
      'CATEGORY_ARCHIVED',
      'Esta categoria está arquivada. Escolha outra ou reative-a.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path, message: 'Categoria arquivada.' }],
    ),
  categorySystem: () =>
    new AppException(
      'CATEGORY_SYSTEM',
      'A categoria "Outros" fica sempre disponível: não pode ser renomeada, movida, arquivada ou excluída.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  categoryLevel: () =>
    new AppException(
      'CATEGORY_LEVEL',
      'Só é possível um nível de subcategorias.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'parentId', message: 'Escolha uma categoria principal.' }],
    ),
  categoryHasChildren: () =>
    new AppException(
      'CATEGORY_HAS_CHILDREN',
      'Esta categoria tem subcategorias. Mova ou exclua as subcategorias antes.',
      HttpStatus.CONFLICT,
    ),
  categoryInUse: () =>
    new AppException(
      'CATEGORY_IN_USE',
      'Esta categoria tem lançamentos. Escolha para qual categoria levá-los antes de excluir, ou arquive-a.',
      HttpStatus.CONFLICT,
    ),
  categoryTypeLocked: () =>
    new AppException(
      'CATEGORY_TYPE_LOCKED',
      'O tipo não pode mudar porque a categoria já tem lançamentos ou subcategorias.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'type', message: 'Tipo bloqueado.' }],
    ),
  reassignInvalid: () =>
    new AppException(
      'REASSIGN_INVALID',
      'Escolha outra categoria ativa, do mesmo tipo, para receber os lançamentos.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'reassignToId', message: 'Categoria inválida.' }],
    ),

  dateInFuture: (path: string) =>
    new AppException(
      'DATE_IN_FUTURE',
      'A data do pagamento não pode ser futura. Deixe o lançamento pendente até lá.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path, message: 'Use uma data até hoje.' }],
    ),
  dateBeforeInitialBalance: (path: string, accountName: string, initialDate: string) =>
    new AppException(
      'DATE_BEFORE_INITIAL_BALANCE',
      `A data é anterior ao saldo inicial da conta "${accountName}" (${brDate(initialDate)}), que já considera esse período.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path, message: `Use uma data a partir de ${brDate(initialDate)}.` }],
    ),
  amountExceedsRemaining: (remaining: number) =>
    new AppException(
      'AMOUNT_EXCEEDS_REMAINING',
      `O valor é maior que o restante a pagar (${formatBRL(remaining)}).`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'amountCents', message: `Máximo: ${formatBRL(remaining)}.` }],
    ),
  amountBelowSettled: (settled: number) =>
    new AppException(
      'AMOUNT_BELOW_SETTLED',
      `O valor não pode ser menor que o já pago (${formatBRL(settled)}). Estorne um pagamento antes.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'amountCents', message: `Mínimo: ${formatBRL(settled)}.` }],
    ),
  invalidState: (message: string) =>
    new AppException('INVALID_STATE', message, HttpStatus.CONFLICT),
  feeManagedByTransfer: () =>
    new AppException(
      'FEE_MANAGED_BY_TRANSFER',
      'Esta é a tarifa de uma transferência: altere-a pela própria transferência.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
};
