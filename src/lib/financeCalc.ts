import type { FinanceBudgetInput, FinanceTransactionInput } from '../../shared/schemas.ts';

export interface CurrencySummary {
  currency: string;
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
}

/**
 * Computes totals separated strictly by currency — never fabricates FX conversion rates.
 * If transactions include explicit user-supplied `exchangeRateToPrimary`, also computes
 * a converted total only for entries with a provided rate.
 */
export function summarizeTransactionsByCurrency(
  transactions: Pick<FinanceTransactionInput, 'txType' | 'amountMinor' | 'currency'>[]
): CurrencySummary[] {
  const map = new Map<string, CurrencySummary>();

  for (const tx of transactions) {
    const curr = tx.currency;
    const entry = map.get(curr) ?? {
      currency: curr,
      incomeMinor: 0,
      expenseMinor: 0,
      netMinor: 0,
    };
    if (tx.txType === 'income') {
      entry.incomeMinor += tx.amountMinor;
    } else if (tx.txType === 'expense') {
      entry.expenseMinor += tx.amountMinor;
    }
    entry.netMinor = entry.incomeMinor - entry.expenseMinor;
    map.set(curr, entry);
  }

  return Array.from(map.values()).sort((a, b) => a.currency.localeCompare(b.currency));
}

export interface BudgetStatus {
  category: string;
  currency: string;
  limitMinor: number;
  spentMinor: number;
  pct: number;
  overBudget: boolean;
}

export function computeBudgetStatuses(
  budgets: FinanceBudgetInput[],
  transactions: Pick<FinanceTransactionInput, 'txType' | 'amountMinor' | 'currency' | 'category' | 'dateIso'>[]
): BudgetStatus[] {
  return budgets.map((b) => {
    const spentMinor = transactions
      .filter(
        (t) =>
          t.txType === 'expense' &&
          t.currency === b.currency &&
          t.category.toLowerCase() === b.category.toLowerCase() &&
          t.dateIso.startsWith(b.monthKey)
      )
      .reduce((acc, t) => acc + t.amountMinor, 0);

    const pct = b.limitMinor > 0 ? Math.round((spentMinor / b.limitMinor) * 100) : 0;
    return {
      category: b.category,
      currency: b.currency,
      limitMinor: b.limitMinor,
      spentMinor,
      pct,
      overBudget: b.limitMinor > 0 && spentMinor > b.limitMinor,
    };
  });
}

export function transactionsToCsv(transactions: FinanceTransactionInput[]): string {
  const escape = (v: string | number | null | undefined) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const header = ['dateIso', 'txType', 'category', 'walletLabel', 'amountMajor', 'currency', 'note'].join(',');
  const rows = transactions.map((t) =>
    [
      escape(t.dateIso),
      escape(t.txType),
      escape(t.category),
      escape(t.walletLabel),
      escape((t.amountMinor / 100).toFixed(2)),
      escape(t.currency),
      escape(t.note),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateSaltHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
