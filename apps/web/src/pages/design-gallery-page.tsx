import { zodResolver } from '@hookform/resolvers/zod';
import { currentYearMonth, type YearMonth } from '@opelaris/shared';
import { ArrowDownLeft, ArrowUpRight, Inbox, Plus, Scale, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { BalanceChart } from '@/components/charts/balance-chart';
import { CategoryDonut } from '@/components/charts/category-donut';
import { IncomeExpenseChart } from '@/components/charts/income-expense-chart';
import { CategoryIcon } from '@/components/data/category-icon';
import { DataTable, Pagination } from '@/components/data/data-table';
import { KpiCard } from '@/components/data/kpi-card';
import { PeriodPicker } from '@/components/data/period-picker';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { type DisplayStatus, StatusBadge } from '@/components/feedback/status-badge';
import { FormField } from '@/components/form/form-field';
import { PageHeader } from '@/components/layout/page-header';
import { BudgetProgress } from '@/components/money/budget-progress';
import { MoneyInput } from '@/components/money/money-input';
import { MoneyValue } from '@/components/money/money-value';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useDocumentTitle } from '@/hooks/use-document-title';

/*
 * Galeria do design system — disponível apenas em desenvolvimento (rota /design).
 * Os valores abaixo são exemplos visuais fixos, identificados como tal na própria tela;
 * nenhuma funcionalidade do produto usa estes dados.
 */

const SAMPLE_ROWS = [
  {
    id: '1',
    description: 'Supermercado',
    category: 'Alimentação',
    icon: 'shopping-cart',
    color: 'orange',
    date: '12/12/2026',
    cents: -38790,
    status: 'paid',
  },
  {
    id: '2',
    description: 'Salário',
    category: 'Salário',
    icon: 'briefcase',
    color: 'emerald',
    date: '05/12/2026',
    cents: 650000,
    status: 'received',
  },
  {
    id: '3',
    description: 'Conta de luz',
    category: 'Moradia',
    icon: 'zap',
    color: 'amber',
    date: '20/12/2026',
    cents: -21450,
    status: 'pending',
  },
  {
    id: '4',
    description: 'Internet',
    category: 'Moradia',
    icon: 'wifi',
    color: 'sky',
    date: '08/12/2026',
    cents: -11990,
    status: 'overdue',
  },
] as const;

type SampleRow = (typeof SAMPLE_ROWS)[number];

const exampleSchema = z.object({
  description: z.string().trim().min(1, 'Informe a descrição.').max(120, 'Use até 120 caracteres.'),
  amount: z
    .number({ error: 'Informe o valor.' })
    .int()
    .positive('O valor deve ser maior que zero.')
    .nullable()
    .refine((value) => value !== null, 'Informe o valor.'),
  date: z.iso.date('Informe uma data válida.'),
  category: z.string().min(1, 'Escolha uma categoria.'),
});

type ExampleForm = z.input<typeof exampleSchema>;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="border-b pb-2 text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function ExampleFormDemo() {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<ExampleForm>({
    resolver: zodResolver(exampleSchema),
    defaultValues: { description: '', amount: null, date: '', category: '' },
  });

  return (
    <form
      noValidate
      onSubmit={handleSubmit(() => {
        toast.success('Formulário válido (exemplo, nada foi salvo).');
        reset();
      })}
      className="grid max-w-xl gap-4 rounded-xl border bg-card p-5"
    >
      <FormField label="Descrição" required error={errors.description?.message}>
        {(control) => <Input {...control} {...register('description')} autoComplete="off" />}
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Valor" required error={errors.amount?.message}>
          {(field) => (
            <Controller
              control={control}
              name="amount"
              render={({ field: { value, onChange, onBlur, ref } }) => (
                <MoneyInput
                  {...field}
                  ref={ref}
                  value={value}
                  onValueChange={onChange}
                  onBlur={onBlur}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Data" required error={errors.date?.message}>
          {(field) => <Input {...field} type="date" {...register('date')} />}
        </FormField>
      </div>
      <FormField
        label="Categoria"
        required
        error={errors.category?.message}
        description="Usada nos relatórios de gastos."
      >
        {(field) => (
          <Controller
            control={control}
            name="category"
            render={({ field: { value, onChange } }) => (
              <Select value={value} onValueChange={onChange}>
                <SelectTrigger {...field}>
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="food">Alimentação</SelectItem>
                  <SelectItem value="home">Moradia</SelectItem>
                  <SelectItem value="transport">Transporte</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        )}
      </FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => reset()}>
          Limpar
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          Salvar exemplo
        </Button>
      </div>
    </form>
  );
}

export default function DesignGalleryPage() {
  useDocumentTitle('Design system');
  const [period, setPeriod] = useState<YearMonth>(() => currentYearMonth());
  const [page, setPage] = useState(1);
  const [notifications, setNotifications] = useState(true);
  const statuses: DisplayStatus[] = [
    'pending',
    'partial',
    'paid',
    'received',
    'overdue',
    'canceled',
    'open',
    'closed',
  ];

  return (
    <div className="space-y-10">
      <PageHeader
        title="Design system"
        description="Galeria de componentes (somente em desenvolvimento). Valores ilustrativos."
        actions={<PeriodPicker value={period} onChange={setPeriod} />}
      />

      <Section title="Botões">
        <div className="flex flex-wrap gap-2">
          <Button>
            <Plus aria-hidden />
            Principal
          </Button>
          <Button variant="secondary">Secundário</Button>
          <Button variant="outline">Contorno</Button>
          <Button variant="ghost">Discreto</Button>
          <Button variant="link">Link</Button>
          <Button variant="destructive">Excluir</Button>
          <Button disabled>Desabilitado</Button>
        </div>
      </Section>

      <Section title="Valores e situações">
        <div className="flex flex-wrap items-center gap-6">
          <MoneyValue cents={1234567} className="text-xl font-semibold" />
          <MoneyValue cents={650000} tone="income" />
          <MoneyValue cents={38790} tone="expense" />
          <MoneyValue cents={-12000} tone="auto" />
        </div>
        <div className="flex flex-wrap gap-2">
          {statuses.map((status) => (
            <StatusBadge key={status} status={status} />
          ))}
        </div>
      </Section>

      <Section title="Indicadores">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
          <KpiCard
            label="Saldo atual"
            valueCents={1254320}
            icon={Wallet}
            hint="Em 3 contas"
            to="/design"
          />
          <KpiCard
            label="Receitas"
            valueCents={650000}
            tone="income"
            icon={ArrowDownLeft}
            hint="Previsto: R$ 7.000,00"
          />
          <KpiCard
            label="Despesas"
            valueCents={412050}
            tone="expense"
            icon={ArrowUpRight}
            hint="Previsto: R$ 4.980,00"
          />
          <KpiCard label="Resultado" icon={Scale} isLoading />
        </div>
      </Section>

      <Section title="Limites e metas">
        <div className="grid gap-6 rounded-xl border bg-card p-5 md:grid-cols-2">
          <BudgetProgress
            kind="expense_limit"
            status="within"
            label="Alimentação"
            plannedCents={150000}
            actualCents={82000}
            expectedCents={20000}
            balanceCents={48000}
          />
          <BudgetProgress
            kind="expense_limit"
            status="warning"
            label="Lazer"
            plannedCents={50000}
            actualCents={42000}
            balanceCents={8000}
          />
          <BudgetProgress
            kind="expense_limit"
            status="exceeded"
            label="Transporte"
            plannedCents={40000}
            actualCents={46500}
            balanceCents={-6500}
          />
          <BudgetProgress
            kind="income_goal"
            status="in_progress"
            label="Freelas"
            plannedCents={300000}
            actualCents={180000}
            expectedCents={60000}
            balanceCents={120000}
          />
        </div>
      </Section>

      <Section title="Tabela responsiva">
        <DataTable<SampleRow>
          caption="Lançamentos de exemplo"
          rows={[...SAMPLE_ROWS]}
          getRowId={(row) => row.id}
          onRowClick={(row) => toast(`Abrir "${row.description}" (exemplo)`)}
          columns={[
            {
              id: 'description',
              header: 'Descrição',
              cell: (row) => (
                <div className="flex items-center gap-3">
                  <CategoryIcon icon={row.icon} color={row.color} size="sm" />
                  <div>
                    <p className="font-medium">{row.description}</p>
                    <p className="text-xs text-muted-foreground">{row.category}</p>
                  </div>
                </div>
              ),
            },
            {
              id: 'date',
              header: 'Data',
              cell: (row) => <span className="tabular-nums">{row.date}</span>,
            },
            {
              id: 'status',
              header: 'Situação',
              cell: (row) => <StatusBadge status={row.status} />,
            },
            {
              id: 'amount',
              header: 'Valor',
              align: 'right',
              cell: (row) => <MoneyValue cents={row.cents} tone="auto" />,
            },
          ]}
          renderMobileItem={(row) => (
            <div className="flex items-center gap-3">
              <CategoryIcon icon={row.icon} color={row.color} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{row.description}</p>
                <p className="text-xs text-muted-foreground">
                  {row.date} · {row.category}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <MoneyValue cents={row.cents} tone="auto" className="font-medium" />
                <StatusBadge status={row.status} />
              </div>
            </div>
          )}
          footer={<Pagination page={page} pageSize={20} total={135} onPageChange={setPage} />}
        />
      </Section>

      <Section title="Gráficos">
        <div className="grid gap-4 lg:grid-cols-2">
          <CategoryDonut
            title="Gastos por categoria"
            description="Exemplo ilustrativo"
            slices={[
              { id: 'a', label: 'Moradia', valueCents: 180000, colorSlot: 1 },
              { id: 'b', label: 'Alimentação', valueCents: 95000, colorSlot: 2 },
              { id: 'c', label: 'Transporte', valueCents: 42000, colorSlot: 3 },
              { id: 'd', label: 'Lazer', valueCents: 31000, colorSlot: 4 },
              { id: 'e', label: 'Saúde', valueCents: 22000, colorSlot: 5 },
            ]}
            onSelect={(slice) => toast(`Filtrar por ${slice.label} (exemplo)`)}
          />
          <IncomeExpenseChart
            title="Receitas x despesas"
            description="Exemplo ilustrativo — últimos 6 meses"
            data={[
              { label: 'Jul', incomeCents: 620000, expenseCents: 480000 },
              { label: 'Ago', incomeCents: 640000, expenseCents: 530000 },
              { label: 'Set', incomeCents: 610000, expenseCents: 655000 },
              { label: 'Out', incomeCents: 700000, expenseCents: 510000 },
              { label: 'Nov', incomeCents: 650000, expenseCents: 498000 },
              { label: 'Dez', incomeCents: 690000, expenseCents: 412050 },
            ]}
          />
        </div>
        <BalanceChart
          title="Evolução do saldo"
          description="Exemplo ilustrativo — realizado e previsto até o fim do mês"
          points={[
            { label: '01/12', balanceCents: 980000, kind: 'actual' },
            { label: '05/12', balanceCents: 1610000, kind: 'actual' },
            { label: '10/12', balanceCents: 1420000, kind: 'actual' },
            { label: '14/12', balanceCents: 1254320, kind: 'actual' },
            { label: '20/12', balanceCents: 1080000, kind: 'forecast' },
            { label: '25/12', balanceCents: 1010000, kind: 'forecast' },
            { label: '31/12', balanceCents: 940000, kind: 'forecast' },
          ]}
        />
      </Section>

      <Section title="Formulário (React Hook Form + Zod)">
        <ExampleFormDemo />
      </Section>

      <Section title="Estados">
        <div className="grid gap-4 md:grid-cols-2">
          <EmptyState
            icon={Inbox}
            title="Nenhum lançamento neste mês"
            description="Registre sua primeira receita ou despesa para começar."
            action={<Button>Novo lançamento</Button>}
          />
          <ErrorState
            message="Não foi possível conectar ao servidor. Verifique sua internet."
            onRetry={() => toast('Tentando novamente (exemplo)')}
          />
        </div>
      </Section>

      <Section title="Diálogos, avisos e controles">
        <div className="flex flex-wrap items-center gap-3">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline">Confirmar exclusão</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir lançamento?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta ação não pode ser desfeita. O saldo da conta será recalculado.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={() => toast.success('Excluído (exemplo)')}>
                  Excluir
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button variant="outline" onClick={() => toast.success('Lançamento salvo.')}>
            Aviso de sucesso
          </Button>
          <Button variant="outline" onClick={() => toast.error('Não foi possível salvar.')}>
            Aviso de erro
          </Button>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={notifications} onCheckedChange={setNotifications} />
            Notificações
          </label>
        </div>
      </Section>
    </div>
  );
}
