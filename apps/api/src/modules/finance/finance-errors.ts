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
      'O tipo não pode mudar porque a categoria já tem lançamentos, subcategorias, limites ou metas.',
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
  receivableManagedByCard: () =>
    new AppException(
      'RECEIVABLE_MANAGED_BY_CARD',
      'Esta receita soma as compras da pessoa na fatura: valor, descrição, datas e responsável mudam pelas compras. Se a pessoa não vai mais pagar, cancele a receita.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  receivableNeedsAccount: () =>
    new AppException(
      'ACCOUNT_REQUIRED',
      'Cadastre uma conta antes: é nela que o valor da pessoa será recebido.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'personId', message: 'Cadastre uma conta para receber.' }],
    ),
  feeManagedByTransfer: () =>
    new AppException(
      'FEE_MANAGED_BY_TRANSFER',
      'Esta é a tarifa de uma transferência: altere-a pela própria transferência.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),

  cardNameInUse: () =>
    new AppException(
      'NAME_IN_USE',
      'Já existe um cartão ativo com este nome.',
      HttpStatus.CONFLICT,
      [{ path: 'name', message: 'Já existe um cartão ativo com este nome.' }],
    ),
  cardArchived: (name: string) =>
    new AppException(
      'CARD_ARCHIVED',
      `O cartão "${name}" está arquivado. Reative-o para registrar novas compras.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'cardId', message: 'Cartão arquivado.' }],
    ),
  cardHasHistory: () =>
    new AppException(
      'CARD_HAS_HISTORY',
      'Este cartão tem compras ou faturas e não pode ser excluído. Você pode arquivá-lo.',
      HttpStatus.CONFLICT,
    ),
  cycleChangeRequired: () =>
    new AppException(
      'CYCLE_CHANGE_REQUIRED',
      'Escolha se o novo fechamento/vencimento vale já para a fatura atual, só a partir da próxima ou se é uma correção do cadastro.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'cycleChange', message: 'Escolha quando a mudança passa a valer.' }],
    ),
  defaultAccountInvalid: () =>
    new AppException('NOT_FOUND', 'Conta não encontrada.', HttpStatus.UNPROCESSABLE_ENTITY, [
      { path: 'defaultAccountId', message: 'Conta não encontrada.' },
    ]),
  purchaseDateInFuture: () =>
    new AppException(
      'DATE_IN_FUTURE',
      'A data da compra não pode ser futura.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'date', message: 'Use uma data até hoje.' }],
    ),
  limitExceeded: (available: number, needed: number) =>
    new AppException(
      'LIMIT_EXCEEDED',
      `Esta compra (${formatBRL(needed)}) passa do limite disponível do cartão (${formatBRL(available)}). Confirme para registrar mesmo assim.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'totalCents', message: `Disponível: ${formatBRL(available)}.` }],
    ),
  purchaseLocked: () =>
    new AppException(
      'PURCHASE_LOCKED',
      'Esta compra já tem parcela em fatura fechada ou paga (ou crédito/antecipação): só descrição, categoria, pessoa e observações podem mudar. Para corrigir valor, parcelas, data ou cartão, cancele e lance de novo.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  refundExceeds: (max: number) =>
    new AppException(
      'AMOUNT_EXCEEDS_REMAINING',
      `O estorno não pode passar de ${formatBRL(max)} (total da compra menos créditos já lançados).`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'amountCents', message: `Máximo: ${formatBRL(max)}.` }],
    ),
  anticipateExceeds: (max: number) =>
    new AppException(
      'ANTICIPATE_EXCEEDS',
      max === 0
        ? 'Não há parcelas futuras para antecipar.'
        : `Só há ${max} parcela(s) futura(s) para antecipar.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'count', message: `Máximo: ${max}.` }],
    ),
  discountExceeds: (max: number) =>
    new AppException(
      'AMOUNT_EXCEEDS_REMAINING',
      `O desconto não pode passar do valor antecipado (${formatBRL(max)}).`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'discountCents', message: `Máximo: ${formatBRL(max)}.` }],
    ),
  chargeAlreadyPaid: () =>
    new AppException(
      'CHARGE_PAID',
      'Sem este lançamento a fatura ficaria paga a mais. Estorne um pagamento antes.',
      HttpStatus.CONFLICT,
    ),
  adjustmentExceeds: (max: number) =>
    new AppException(
      'ADJUSTMENT_EXCEEDS',
      max > 0
        ? `O ajuste pode reduzir no máximo ${formatBRL(max)}: a fatura não pode ficar negativa nem abaixo do que já foi pago.`
        : 'Não há valor em aberto para reduzir nesta fatura. Se ela já foi paga, estorne o pagamento antes.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  installmentsSumMismatch: (total: number, sum: number) =>
    new AppException(
      'INSTALLMENTS_SUM_MISMATCH',
      `A soma das parcelas (${formatBRL(sum)}) precisa ser igual ao total da compra (${formatBRL(total)}).`,
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  installmentLocked: (number: number) =>
    new AppException(
      'INSTALLMENT_LOCKED',
      `A parcela ${number} está em fatura fechada ou com pagamento e não pode mudar. Use o ajuste de valor da fatura.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  nothingToPay: () =>
    new AppException(
      'NOTHING_TO_PAY',
      'Esta fatura não tem valor a pagar.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'amountCents', message: 'Nada a pagar.' }],
    ),
  recurrenceStartTooOld: () =>
    new AppException(
      'DATE_TOO_OLD',
      'A primeira data pode ter no máximo um ano.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'startDate', message: 'Use uma data de até um ano atrás.' }],
    ),
  recurrenceEnded: () =>
    new AppException(
      'INVALID_STATE',
      'Esta recorrência não está ativa. Se ela foi encerrada, cadastre outra.',
      HttpStatus.CONFLICT,
    ),
  recurrenceTargetFixed: () =>
    new AppException(
      'INVALID_STATE',
      'Uma recorrência em conta não pode passar para o cartão, nem o contrário. Encerre esta e cadastre outra.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  recurrenceNextDateInvalid: () =>
    new AppException(
      'DATE_INVALID',
      'A próxima data deve ser de hoje em diante e depois da última já lançada.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'nextDate', message: 'Use hoje ou uma data futura ainda não lançada.' }],
    ),
  recurrenceCountTooLow: (launched: number) =>
    new AppException(
      'COUNT_TOO_LOW',
      `Esta recorrência já foi lançada ${launched} vez(es). Use um número maior ou encerre a recorrência.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'maxOccurrences', message: `Use mais que ${launched}.` }],
    ),
  piggyBankNameInUse: () =>
    new AppException(
      'NAME_IN_USE',
      'Já existe um cofrinho com este nome nesta conta.',
      HttpStatus.CONFLICT,
      [{ path: 'name', message: 'Já existe um cofrinho com este nome nesta conta.' }],
    ),
  piggyBankDepositExceeds: (available: number) =>
    new AppException(
      'AMOUNT_EXCEEDS_AVAILABLE',
      available > 0
        ? `O valor é maior que o disponível na conta (${formatBRL(available)}).`
        : 'Esta conta não tem dinheiro livre para guardar.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [
        {
          path: 'amountCents',
          message:
            available > 0
              ? `Disponível na conta: ${formatBRL(available)}.`
              : 'A conta não tem dinheiro livre para guardar.',
        },
      ],
    ),
  piggyBankWithdrawExceeds: (saved: number) =>
    new AppException(
      'AMOUNT_EXCEEDS_SAVED',
      `O valor é maior que o guardado no cofrinho (${formatBRL(saved)}).`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'amountCents', message: `Guardado: ${formatBRL(saved)}.` }],
    ),
  piggyBankHasEntries: () =>
    new AppException(
      'PIGGY_BANK_HAS_ENTRIES',
      'Este cofrinho já foi usado e não pode ser excluído. Você pode encerrá-lo.',
      HttpStatus.CONFLICT,
    ),
  personNameInUse: () =>
    new AppException('NAME_IN_USE', 'Já existe uma pessoa com este nome.', HttpStatus.CONFLICT, [
      { path: 'name', message: 'Já existe uma pessoa com este nome.' },
    ]),
  personInvalid: () =>
    new AppException('NOT_FOUND', 'Pessoa não encontrada.', HttpStatus.UNPROCESSABLE_ENTITY, [
      { path: 'personId', message: 'Pessoa não encontrada.' },
    ]),
  budgetExists: (kind: 'expense_limit' | 'income_goal') =>
    new AppException(
      'BUDGET_EXISTS',
      kind === 'expense_limit'
        ? 'Esta categoria já tem um limite neste mês. Edite o valor existente.'
        : 'Esta categoria já tem uma meta neste mês. Edite o valor existente.',
      HttpStatus.CONFLICT,
      [{ path: 'categoryId', message: 'Já definido neste mês.' }],
    ),
};
