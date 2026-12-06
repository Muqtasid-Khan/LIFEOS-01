import { useEffect, useMemo, useState } from 'react';
import { Download, Lock, Plus, Trash2, Unlock, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FINANCE_TX_TYPES, type FinanceTxType } from '../../../shared/constants.ts';
import type {
  FinanceAssetInput,
  FinanceBillInput,
  FinanceBudgetInput,
  FinanceSavingInput,
  FinanceTransactionInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { saveSecurityPinSettings, type WithId } from '../../lib/db.ts';
import {
  createFinanceAsset,
  createFinanceBill,
  createFinanceBudget,
  createFinanceSaving,
  createFinanceTransaction,
  deleteFinanceAsset,
  deleteFinanceBill,
  deleteFinanceBudget,
  deleteFinanceSaving,
  deleteFinanceTransaction,
  subscribeFinanceAssets,
  subscribeFinanceBills,
  subscribeFinanceBudgets,
  subscribeFinanceSavings,
  subscribeFinanceTransactions,
  updateFinanceBill,
  updateFinanceSaving,
} from '../../lib/dbCollections.ts';
import {
  computeBudgetStatuses,
  generateSaltHex,
  hashPinWithSalt,
  summarizeTransactionsByCurrency,
  transactionsToCsv,
} from '../../lib/financeCalc.ts';
import { formatCurrencyMinor } from '../../lib/formatting.ts';

export function FinancePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, securityPins } = useUser();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'ledger' | 'budgets' | 'savings' | 'bills' | 'networth'>('ledger');
  const [txs, setTxs] = useState<Array<WithId<FinanceTransactionInput>>>([]);
  const [budgets, setBudgets] = useState<Array<WithId<FinanceBudgetInput>>>([]);
  const [savings, setSavings] = useState<Array<WithId<FinanceSavingInput>>>([]);
  const [bills, setBills] = useState<Array<WithId<FinanceBillInput>>>([]);
  const [assets, setAssets] = useState<Array<WithId<FinanceAssetInput>>>([]);
  const [ready, setReady] = useState(false);

  // PIN convenience lock
  const [unlocked, setUnlocked] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [showPinDialog, setShowPinDialog] = useState(false);
  const [newPin, setNewPin] = useState('');

  // Transaction form
  const [txType, setTxType] = useState<FinanceTxType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCurrency, setTxCurrency] = useState('');
  const [txCategory, setTxCategory] = useState('Groceries');
  const [txWallet, setTxWallet] = useState('Cash');
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [txNote, setTxNote] = useState('');

  // Budget form
  const [budgetCat, setBudgetCat] = useState('Groceries');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [budgetMonth, setBudgetMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Saving form
  const [savTitle, setSavTitle] = useState('');
  const [savTarget, setSavTarget] = useState('');

  // Bill form
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDue, setBillDue] = useState(() => new Date().toISOString().slice(0, 10));
  const [billFreq, setBillFreq] = useState<'once' | 'monthly' | 'yearly'>('monthly');
  const [billLinkHome, setBillLinkHome] = useState(true);

  // Asset/Liability form
  const [assetKind, setAssetKind] = useState<'asset' | 'liability'>('asset');
  const [assetTitle, setAssetTitle] = useState('');
  const [assetAmount, setAssetAmount] = useState('');
  const [assetCat, setAssetCat] = useState('Cash & Savings');

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeFinanceTransactions(user.uid, (rows) => {
        setTxs(rows);
        setReady(true);
      }),
      subscribeFinanceBudgets(user.uid, setBudgets),
      subscribeFinanceSavings(user.uid, setSavings),
      subscribeFinanceBills(user.uid, setBills),
      subscribeFinanceAssets(user.uid, setAssets),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const currencySummaries = useMemo(
    () => summarizeTransactionsByCurrency(txs.map((x) => x.data)),
    [txs]
  );

  const budgetStatuses = useMemo(
    () => computeBudgetStatuses(budgets.map((b) => b.data), txs.map((t) => t.data)),
    [budgets, txs]
  );

  const expenseByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of txs) {
      if (row.data.txType !== 'expense') continue;
      const key = `${row.data.category} (${row.data.currency})`;
      map.set(key, (map.get(key) ?? 0) + row.data.amountMinor / 100);
    }
    return Array.from(map.entries()).map(([category, amount]) => ({ category, amount }));
  }, [txs]);

  const netWorthByCurrency = useMemo(() => {
    const map = new Map<string, { assets: number; liabilities: number; net: number }>();
    for (const a of assets) {
      const curr = a.data.currency;
      const e = map.get(curr) ?? { assets: 0, liabilities: 0, net: 0 };
      if (a.data.entryKind === 'asset') e.assets += a.data.amountMinor;
      else e.liabilities += a.data.amountMinor;
      e.net = e.assets - e.liabilities;
      map.set(curr, e);
    }
    return Array.from(map.entries());
  }, [assets]);

  if (!user || !profile || !ready) return <PageSkeleton />;

  const activeCurrency = (txCurrency || profile.currency).toUpperCase().slice(0, 3);
  const hasPin = Boolean(securityPins?.financePinHash);

  if (hasPin && !unlocked) {
    return (
      <div className="space-y-6">
        <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">{t('nav.finance')}</h1>
          <p className="text-xs text-[var(--text-muted)]">{t('financePage.privacyNotice')}</p>
        </div>
        <Card className="max-w-md space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Lock className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t('financePage.pinLockedTitle')}</span>
          </div>
          <Input
            type="password"
            inputMode="numeric"
            value={pinEntry}
            onChange={(e) => setPinEntry(e.target.value)}
            placeholder={t('notesPage.enterPin')}
          />
          <Button
            variant="primary"
            onClick={async () => {
              if (!securityPins?.pinSalt || !securityPins.financePinHash) return;
              const h = await hashPinWithSalt(pinEntry.trim(), securityPins.pinSalt);
              if (h === securityPins.financePinHash) {
                setUnlocked(true);
                setPinEntry('');
              } else {
                showToast({ message: t('notesPage.wrongPin'), variant: 'error' });
              }
            }}
          >
            {t('notesPage.unlock')}
          </Button>
        </Card>
      </div>
    );
  }

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin.trim().length < 4) return;
    const salt = securityPins?.pinSalt || generateSaltHex();
    const hash = await hashPinWithSalt(newPin.trim(), salt);
    await saveSecurityPinSettings(user.uid, {
      pinSalt: salt,
      journalPinHash: securityPins?.journalPinHash ?? null,
      financePinHash: hash,
    });
    setNewPin('');
    setShowPinDialog(false);
    setUnlocked(true);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const major = Number(txAmount);
    if (!Number.isFinite(major) || major <= 0) return;
    await createFinanceTransaction(user.uid, {
      txType,
      amountMinor: Math.round(major * 100),
      currency: /^[A-Z]{3}$/.test(activeCurrency) ? activeCurrency : profile.currency,
      exchangeRateToPrimary: null,
      category: txCategory.trim() || 'General',
      walletLabel: txWallet.trim() || 'Cash',
      dateIso: txDate,
      note: txNote.trim(),
      isDemo: false,
    });
    setTxAmount('');
    setTxNote('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleExportCsv = () => {
    const csv = transactionsToCsv(txs.map((t) => t.data));
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeos-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.finance')}</h1>
          <p className="text-xs font-medium text-[var(--text-muted)]">{t('financePage.privacyNotice')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>{t('reportsPage.exportCsv')}</span>
          </Button>
          {hasPin ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void saveSecurityPinSettings(user.uid, {
                  pinSalt: securityPins?.pinSalt || '',
                  journalPinHash: securityPins?.journalPinHash ?? null,
                  financePinHash: null,
                })
              }
            >
              <Unlock className="h-3.5 w-3.5" />
              <span>{t('notesPage.removePin')}</span>
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setShowPinDialog(true)}>
              <Lock className="h-3.5 w-3.5" />
              <span>{t('financePage.setPin')}</span>
            </Button>
          )}
        </div>
      </div>

      {/* Currency-Separated Summaries (never fabricates FX conversion) */}
      {currencySummaries.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {currencySummaries.map((sum) => (
            <Card key={sum.currency} className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-muted)]">{sum.currency}</span>
                <Wallet className="h-4 w-4 text-[var(--accent-text)]" />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className="text-[var(--text-muted)]">{t('financePage.income')}</p>
                  <p className="font-mono-tabular font-semibold text-[var(--status-success)]">
                    {formatCurrencyMinor(sum.incomeMinor, sum.currency, profile.locale, profile.numeralSystem)}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">{t('financePage.expense')}</p>
                  <p className="font-mono-tabular font-semibold text-[var(--status-danger)]">
                    {formatCurrencyMinor(sum.expenseMinor, sum.currency, profile.locale, profile.numeralSystem)}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">{t('financePage.net')}</p>
                  <p className="font-mono-tabular font-semibold">
                    {formatCurrencyMinor(sum.netMinor, sum.currency, profile.locale, profile.numeralSystem)}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5">
        {(
          [
            { id: 'ledger', label: t('financePage.tabs.ledger') },
            { id: 'budgets', label: t('financePage.tabs.budgets') },
            { id: 'savings', label: t('financePage.tabs.savings') },
            { id: 'bills', label: t('financePage.tabs.bills') },
            { id: 'networth', label: t('financePage.tabs.networth') },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Ledger */}
      {tab === 'ledger' && (
        <div className="space-y-5">
          <Card>
            <form onSubmit={(e) => void handleAddTx(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Select
                label={t('financePage.txType')}
                value={txType}
                onChange={(e) => setTxType(e.target.value as FinanceTxType)}
              >
                {FINANCE_TX_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {t(`financePage.${ft}`)}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                step="0.01"
                min="0"
                label={t('financePage.amount')}
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                required
              />
              <Input
                label={t('onboarding.steps.basics.currency')}
                value={txCurrency || profile.currency}
                onChange={(e) => setTxCurrency(e.target.value.toUpperCase())}
                maxLength={3}
              />
              <Input
                label={t('tasksPage.categoryLabel')}
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
              />
              <Input
                label={t('financePage.wallet')}
                value={txWallet}
                onChange={(e) => setTxWallet(e.target.value)}
              />
              <Input
                type="date"
                label={t('wagePage.dateLabel')}
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
              />
              <div className="sm:col-span-2 lg:col-span-5">
                <Input
                  value={txNote}
                  onChange={(e) => setTxNote(e.target.value)}
                  placeholder={t('financePage.notePlaceholder')}
                  maxLength={400}
                />
              </div>
              <Button type="submit" disabled={!txAmount}>
                <Plus className="h-4 w-4" />
                <span>{t('common.add')}</span>
              </Button>
            </form>
          </Card>

          {expenseByCat.length > 0 && (
            <Card className="space-y-3">
              <h2 className="font-display text-base font-semibold">{t('financePage.expenseBreakdown')}</h2>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expenseByCat}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" vertical={false} />
                    <XAxis dataKey="category" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: '12px',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-card)',
                      }}
                      cursor={{ fill: 'var(--bg-subtle)', opacity: 0.45 }}
                    />
                    <Bar dataKey="amount" fill="var(--accent-primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {txs.length === 0 ? (
            <EmptyState title={t('financePage.noTransactions')} description={t('financePage.privacyNotice')} />
          ) : (
            <Card className="divide-y divide-[var(--border-hairline)] p-0">
              {txs.map((tx) => (
                <div key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {tx.data.category}
                      {tx.data.note ? ` · ${tx.data.note}` : ''}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {tx.data.dateIso} · {tx.data.walletLabel} · {t(`financePage.${tx.data.txType}`)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono-tabular text-sm font-semibold ${
                        tx.data.txType === 'income'
                          ? 'text-[var(--status-success)]'
                          : tx.data.txType === 'expense'
                            ? 'text-[var(--status-danger)]'
                            : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {tx.data.txType === 'expense' ? '-' : ''}
                      {formatCurrencyMinor(
                        tx.data.amountMinor,
                        tx.data.currency,
                        profile.locale,
                        profile.numeralSystem
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => void deleteFinanceTransaction(user.uid, tx.id)}
                      className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* Budgets */}
      {tab === 'budgets' && (
        <div className="space-y-4">
          <Card>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const limitMajor = Number(budgetLimit);
                if (!budgetCat.trim() || !Number.isFinite(limitMajor) || limitMajor <= 0) return;
                await createFinanceBudget(user.uid, {
                  category: budgetCat.trim(),
                  monthKey: budgetMonth,
                  limitMinor: Math.round(limitMajor * 100),
                  currency: profile.currency,
                });
                setBudgetLimit('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-4"
            >
              <Input label={t('tasksPage.categoryLabel')} value={budgetCat} onChange={(e) => setBudgetCat(e.target.value)} />
              <Input
                type="month"
                label={t('financePage.monthLabel')}
                value={budgetMonth}
                onChange={(e) => setBudgetMonth(e.target.value)}
              />
              <Input
                type="number"
                step="0.01"
                label={`${t('financePage.monthlyLimit')} (${profile.currency})`}
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
              />
              <div className="flex items-end">
                <Button type="submit" disabled={!budgetLimit}>
                  <Plus className="h-4 w-4" />
                  <span>{t('common.add')}</span>
                </Button>
              </div>
            </form>
          </Card>

          {budgets.length === 0 ? (
            <EmptyState title={t('financePage.noBudgets')} description={t('modules.finance.description')} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {budgets.map((b, idx) => {
                const status = budgetStatuses[idx];
                return (
                  <Card key={b.id} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{b.data.category}</p>
                        <p className="text-xs text-[var(--text-muted)]">{b.data.monthKey}</p>
                      </div>
                      <Button size="sm" variant="ghost" onClick={() => void deleteFinanceBudget(user.uid, b.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className={`progress-fill h-full rounded-full ${status?.overBudget ? 'bg-[var(--status-danger)]' : 'bg-[var(--accent-primary)]'}`}
                        style={{ width: `${Math.min(100, status?.pct ?? 0)}%` }}
                      />
                    </div>
                    <p className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                      {formatCurrencyMinor(status?.spentMinor ?? 0, b.data.currency, profile.locale, profile.numeralSystem)}{' '}
                      / {formatCurrencyMinor(b.data.limitMinor, b.data.currency, profile.locale, profile.numeralSystem)} (
                      {status?.pct ?? 0}%)
                    </p>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Savings */}
      {tab === 'savings' && (
        <div className="space-y-4">
          <Card>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const targetMajor = Number(savTarget);
                if (!savTitle.trim() || !Number.isFinite(targetMajor) || targetMajor <= 0) return;
                await createFinanceSaving(user.uid, {
                  title: savTitle.trim(),
                  targetMinor: Math.round(targetMajor * 100),
                  currentMinor: 0,
                  currency: profile.currency,
                  targetDate: null,
                  notes: '',
                });
                setSavTitle('');
                setSavTarget('');
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <Input
                value={savTitle}
                onChange={(e) => setSavTitle(e.target.value)}
                placeholder={t('financePage.savingPlaceholder')}
              />
              <Input
                type="number"
                step="0.01"
                value={savTarget}
                onChange={(e) => setSavTarget(e.target.value)}
                placeholder={`${t('financePage.targetAmount')} (${profile.currency})`}
              />
              <Button type="submit" disabled={!savTitle.trim() || !savTarget}>
                <Plus className="h-4 w-4" />
                <span>{t('common.add')}</span>
              </Button>
            </form>
          </Card>

          {savings.length === 0 ? (
            <EmptyState title={t('financePage.noSavings')} description={t('modules.finance.description')} />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {savings.map((s) => {
                const pct = s.data.targetMinor > 0 ? Math.min(100, Math.round((s.data.currentMinor / s.data.targetMinor) * 100)) : 0;
                return (
                  <Card key={s.id} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">{s.data.title}</h3>
                      <Button size="sm" variant="ghost" onClick={() => void deleteFinanceSaving(user.uid, s.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div className="progress-fill h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono-tabular">
                        {formatCurrencyMinor(s.data.currentMinor, s.data.currency, profile.locale, profile.numeralSystem)} /{' '}
                        {formatCurrencyMinor(s.data.targetMinor, s.data.currency, profile.locale, profile.numeralSystem)}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void updateFinanceSaving(user.uid, s.id, {
                            ...s.data,
                            currentMinor: s.data.currentMinor + 1000,
                          })
                        }
                      >
                        +10 {s.data.currency}
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Bills */}
      {tab === 'bills' && (
        <div className="space-y-4">
          <Card>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(billAmount);
                if (!billTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
                await createFinanceBill(user.uid, {
                  title: billTitle.trim(),
                  amountMinor: Math.round(amt * 100),
                  currency: profile.currency,
                  dueDate: billDue,
                  frequency: billFreq,
                  paidForCurrentCycle: false,
                  linkToHome: billLinkHome,
                });
                setBillTitle('');
                setBillAmount('');
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-5"
            >
              <Input
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                placeholder={t('financePage.billTitlePlaceholder')}
              />
              <Input
                type="number"
                step="0.01"
                value={billAmount}
                onChange={(e) => setBillAmount(e.target.value)}
                placeholder={profile.currency}
              />
              <Input type="date" value={billDue} onChange={(e) => setBillDue(e.target.value)} />
              <Select
                value={billFreq}
                onChange={(e) => setBillFreq(e.target.value as 'once' | 'monthly' | 'yearly')}
              >
                <option value="once">{t('extraUi.billFreq.once')}</option>
                <option value="monthly">{t('extraUi.billFreq.monthly')}</option>
                <option value="yearly">{t('extraUi.billFreq.yearly')}</option>
              </Select>
              <Button type="submit" disabled={!billTitle.trim() || !billAmount}>
                <Plus className="h-4 w-4" />
                <span>{t('common.add')}</span>
              </Button>
              <label className="sm:col-span-5 flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={billLinkHome}
                  onChange={(e) => setBillLinkHome(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
                <span>{t('financePage.linkBillHome')}</span>
              </label>
            </form>
          </Card>

          {bills.length === 0 ? (
            <EmptyState title={t('financePage.noBills')} description={t('modules.finance.description')} />
          ) : (
            <div className="space-y-2.5">
              {bills.map((bill) => (
                <Card key={bill.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold">{bill.data.title}</p>
                    <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {bill.data.dueDate} ·{' '}
                      {formatCurrencyMinor(bill.data.amountMinor, bill.data.currency, profile.locale, profile.numeralSystem)}
                      {bill.data.linkToHome ? ` · ${t('nav.home')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant={bill.data.paidForCurrentCycle ? 'primary' : 'secondary'}
                      onClick={() =>
                        void updateFinanceBill(user.uid, bill.id, {
                          ...bill.data,
                          paidForCurrentCycle: !bill.data.paidForCurrentCycle,
                        })
                      }
                    >
                      {bill.data.paidForCurrentCycle ? t('homePage.billPaid') : t('homePage.markBillPaid')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void deleteFinanceBill(user.uid, bill.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Assets & Liabilities */}
      {tab === 'networth' && (
        <div className="space-y-4">
          {netWorthByCurrency.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {netWorthByCurrency.map(([curr, nw]) => (
                <Card key={curr} variant="sand" className="space-y-1">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    {curr} · {t('financePage.netWorthLabel')}
                  </p>
                  <p className="font-mono-tabular text-2xl sm:text-3xl font-semibold">
                    {formatCurrencyMinor(nw.net, curr, profile.locale, profile.numeralSystem)}
                  </p>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = Number(assetAmount);
                if (!assetTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
                await createFinanceAsset(user.uid, {
                  entryKind: assetKind,
                  title: assetTitle.trim(),
                  amountMinor: Math.round(amt * 100),
                  currency: profile.currency,
                  category: assetCat.trim() || 'General',
                });
                setAssetTitle('');
                setAssetAmount('');
              }}
              className="grid grid-cols-1 gap-3 sm:grid-cols-5"
            >
              <Select
                value={assetKind}
                onChange={(e) => setAssetKind(e.target.value as 'asset' | 'liability')}
              >
                <option value="asset">{t('financePage.assetKind')}</option>
                <option value="liability">{t('financePage.liabilityKind')}</option>
              </Select>
              <Input
                value={assetTitle}
                onChange={(e) => setAssetTitle(e.target.value)}
                placeholder={t('financePage.assetPlaceholder')}
              />
              <Input
                type="number"
                step="0.01"
                value={assetAmount}
                onChange={(e) => setAssetAmount(e.target.value)}
                placeholder={profile.currency}
              />
              <Input value={assetCat} onChange={(e) => setAssetCat(e.target.value)} />
              <Button type="submit" disabled={!assetTitle.trim() || !assetAmount}>
                <Plus className="h-4 w-4" />
                <span>{t('common.add')}</span>
              </Button>
            </form>
          </Card>

          <div className="space-y-2">
            {assets.map((a) => (
              <Card key={a.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-semibold">{a.data.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {a.data.entryKind === 'asset' ? t('financePage.assetKind') : t('financePage.liabilityKind')} ·{' '}
                    {a.data.category}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-sm font-semibold">
                    {formatCurrencyMinor(a.data.amountMinor, a.data.currency, profile.locale, profile.numeralSystem)}
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => void deleteFinanceAsset(user.uid, a.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      <Dialog
        open={showPinDialog}
        onClose={() => setShowPinDialog(false)}
        title={t('financePage.setPin')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowPinDialog(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="finance-pin-form">
              {t('common.save')}
            </Button>
          </div>
        }
      >
        <form id="finance-pin-form" onSubmit={(e) => void handleSavePin(e)} className="space-y-3">
          <Input
            type="password"
            inputMode="numeric"
            minLength={4}
            maxLength={12}
            label={t('notesPage.newPinLabel')}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            required
          />
          <p className="text-xs text-[var(--text-muted)]">{t('notesPage.pinConvenienceNote')}</p>
        </form>
      </Dialog>
    </div>
  );
}
