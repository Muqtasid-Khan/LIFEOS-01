import { useEffect, useState } from 'react';
import { Check, CheckSquare, Plus, Receipt, ShoppingCart, Trash2, Utensils } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  CHORE_FREQUENCIES,
  MEAL_TYPES,
  type ChoreFrequency,
  type MealType,
} from '../../../shared/constants.ts';
import type {
  ChoreInput,
  FinanceBillInput,
  GroceryItemInput,
  MealPlanInput,
} from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import type { WithId } from '../../lib/db.ts';
import {
  createChore,
  createGroceryItem,
  createMealPlan,
  deleteChore,
  deleteGroceryItem,
  deleteMealPlan,
  subscribeChores,
  subscribeFinanceBills,
  subscribeGroceryItems,
  subscribeMealPlans,
  updateChore,
  updateFinanceBill,
  updateGroceryItem,
} from '../../lib/dbCollections.ts';
import { formatCurrencyMinor } from '../../lib/formatting.ts';

function computeNextChoreDue(baseIso: string, freq: ChoreFrequency): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  if (freq === 'daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (freq === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (freq === 'biweekly') d.setUTCDate(d.getUTCDate() + 14);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

export function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile } = useUser();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'chores' | 'groceries' | 'meals' | 'bills'>('chores');
  const [chores, setChores] = useState<Array<WithId<ChoreInput>>>([]);
  const [groceries, setGroceries] = useState<Array<WithId<GroceryItemInput>>>([]);
  const [meals, setMeals] = useState<Array<WithId<MealPlanInput>>>([]);
  const [bills, setBills] = useState<Array<WithId<FinanceBillInput>>>([]);
  const [ready, setReady] = useState(false);

  // Forms
  const [choreTitle, setChoreTitle] = useState('');
  const [choreFreq, setChoreFreq] = useState<ChoreFrequency>('weekly');
  const [choreAssignee, setChoreAssignee] = useState('');

  const [groceryName, setGroceryName] = useState('');
  const [groceryQty, setGroceryQty] = useState('');
  const [groceryCat, setGroceryCat] = useState('Pantry');

  const [mealDate, setMealDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [mealType, setMealType] = useState<MealType>('dinner');
  const [mealTitle, setMealTitle] = useState('');
  const [mealIngredients, setMealIngredients] = useState('');

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeChores(user.uid, (rows) => {
        setChores(rows);
        setReady(true);
      }),
      subscribeGroceryItems(user.uid, setGroceries),
      subscribeMealPlans(user.uid, setMeals),
      subscribeFinanceBills(user.uid, setBills),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  if (!user || !profile || !ready) return <PageSkeleton />;

  const todayIso = new Date().toISOString().slice(0, 10);
  const homeBills = bills.filter((b) => b.data.linkToHome);

  const handleAddChore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!choreTitle.trim()) return;
    await createChore(user.uid, {
      title: choreTitle.trim(),
      frequency: choreFreq,
      assignee: choreAssignee.trim(),
      lastDoneDate: null,
      nextDueDate: todayIso,
      completed: false,
    });
    setChoreTitle('');
    setChoreAssignee('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleCompleteChore = async (c: WithId<ChoreInput>) => {
    const nextDue = computeNextChoreDue(todayIso, c.data.frequency);
    await updateChore(user.uid, c.id, {
      ...c.data,
      lastDoneDate: todayIso,
      nextDueDate: nextDue,
      completed: false,
    });
    showToast({ message: t('homePage.choreCompletedNext', { date: nextDue }), variant: 'success' });
  };

  const handleAddGrocery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groceryName.trim()) return;
    await createGroceryItem(user.uid, {
      name: groceryName.trim(),
      quantity: groceryQty.trim(),
      category: groceryCat.trim() || 'Pantry',
      checked: false,
      fromMealPlanId: null,
    });
    setGroceryName('');
    setGroceryQty('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleClearCheckedGroceries = async () => {
    const checked = groceries.filter((g) => g.data.checked);
    await Promise.all(checked.map((g) => deleteGroceryItem(user.uid, g.id)));
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleAddMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealTitle.trim()) return;
    const ingredients = mealIngredients
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 30);
    await createMealPlan(user.uid, {
      dateIso: mealDate,
      mealType,
      title: mealTitle.trim(),
      ingredients,
      notes: '',
    });
    setMealTitle('');
    setMealIngredients('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleSendIngredientsToGrocery = async (meal: WithId<MealPlanInput>) => {
    const existingNames = new Set(groceries.map((g) => g.data.name.toLowerCase()));
    const toAdd = meal.data.ingredients.filter((ing) => !existingNames.has(ing.toLowerCase()));
    if (toAdd.length === 0) {
      showToast({ message: t('homePage.ingredientsAlreadyListed'), variant: 'info' });
      return;
    }
    await Promise.all(
      toAdd.map((ing) =>
        createGroceryItem(user.uid, {
          name: ing,
          quantity: '',
          category: 'Meal plan',
          checked: false,
          fromMealPlanId: meal.id,
        })
      )
    );
    showToast({ message: t('homePage.ingredientsAddedCount', { count: toAdd.length }), variant: 'success' });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t('nav.home')}
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('modules.home.description')}</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5">
        {(
          [
            { id: 'chores', label: t('homePage.choresTab'), icon: <CheckSquare className="h-3.5 w-3.5" /> },
            { id: 'groceries', label: t('homePage.groceriesTab'), icon: <ShoppingCart className="h-3.5 w-3.5" /> },
            { id: 'meals', label: t('homePage.mealsTab'), icon: <Utensils className="h-3.5 w-3.5" /> },
            { id: 'bills', label: t('homePage.billsTab'), icon: <Receipt className="h-3.5 w-3.5" /> },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex items-center gap-1.5 min-h-9 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {tab === 'chores' && (
        <div className="space-y-4">
          <Card>
            <form onSubmit={(e) => void handleAddChore(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <Input
                  value={choreTitle}
                  onChange={(e) => setChoreTitle(e.target.value)}
                  placeholder={t('homePage.chorePlaceholder')}
                  maxLength={160}
                />
              </div>
              <Select value={choreFreq} onChange={(e) => setChoreFreq(e.target.value as ChoreFrequency)}>
                {CHORE_FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {t(`homePage.freq.${f}`)}
                  </option>
                ))}
              </Select>
              <div className="flex gap-2">
                <Input
                  value={choreAssignee}
                  onChange={(e) => setChoreAssignee(e.target.value)}
                  placeholder={t('homePage.assigneePlaceholder')}
                  maxLength={80}
                />
                <Button type="submit" disabled={!choreTitle.trim()}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </Card>

          {chores.length === 0 ? (
            <EmptyState title={t('homePage.noChores')} description={t('modules.home.description')} />
          ) : (
            <div className="space-y-2.5">
              {chores.map((c) => {
                const isOverdue = Boolean(c.data.nextDueDate && c.data.nextDueDate <= todayIso);
                return (
                  <Card key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">{c.data.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {t(`homePage.freq.${c.data.frequency}`)}
                        {c.data.assignee ? ` · ${c.data.assignee}` : ''}
                        {c.data.nextDueDate ? ` · ${t('homePage.nextDue')}: ${c.data.nextDueDate}` : ''}
                        {isOverdue ? ` · ${t('tasksPage.overdue')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void handleCompleteChore(c)}>
                        <Check className="h-3.5 w-3.5" />
                        <span>{t('homePage.markDone')}</span>
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void deleteChore(user.uid, c.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'groceries' && (
        <div className="space-y-4">
          <Card>
            <form onSubmit={(e) => void handleAddGrocery(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <Input
                  value={groceryName}
                  onChange={(e) => setGroceryName(e.target.value)}
                  placeholder={t('homePage.groceryPlaceholder')}
                  maxLength={140}
                />
              </div>
              <Input
                value={groceryQty}
                onChange={(e) => setGroceryQty(e.target.value)}
                placeholder={t('homePage.quantityPlaceholder')}
                maxLength={40}
              />
              <div className="flex gap-2">
                <Input
                  value={groceryCat}
                  onChange={(e) => setGroceryCat(e.target.value)}
                  placeholder={t('homePage.categoryPlaceholder')}
                  maxLength={60}
                />
                <Button type="submit" disabled={!groceryName.trim()}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </Card>

          {groceries.some((g) => g.data.checked) && (
            <div className="flex justify-end">
              <Button size="sm" variant="secondary" onClick={() => void handleClearCheckedGroceries()}>
                {t('homePage.clearChecked')}
              </Button>
            </div>
          )}

          {groceries.length === 0 ? (
            <EmptyState title={t('homePage.noGroceries')} description={t('homePage.groceriesTab')} />
          ) : (
            <Card className="divide-y divide-[var(--border-hairline)] p-0">
              {groceries.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <label className="flex flex-1 items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={item.data.checked}
                      onChange={() =>
                        void updateGroceryItem(user.uid, item.id, {
                          ...item.data,
                          checked: !item.data.checked,
                        })
                      }
                      className="h-4 w-4 accent-[var(--accent-primary)]"
                    />
                    <span
                      className={`text-sm font-medium ${
                        item.data.checked ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {item.data.name}
                      {item.data.quantity ? ` (${item.data.quantity})` : ''}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">· {item.data.category}</span>
                  </label>
                  <button
                    type="button"
                    aria-label={t('common.delete')}
                    onClick={() => void deleteGroceryItem(user.uid, item.id)}
                    className="rounded p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {tab === 'meals' && (
        <div className="space-y-4">
          <Card>
            <form onSubmit={(e) => void handleAddMeal(e)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                type="date"
                label={t('homePage.mealDate')}
                value={mealDate}
                onChange={(e) => setMealDate(e.target.value)}
              />
              <Select
                label={t('homePage.mealType')}
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
              >
                {MEAL_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {t(`homePage.meals.${mt}`)}
                  </option>
                ))}
              </Select>
              <Input
                label={t('homePage.mealTitle')}
                value={mealTitle}
                onChange={(e) => setMealTitle(e.target.value)}
                placeholder={t('extraUi.placeholders.mealTitle')}
                required
              />
              <Input
                label={t('homePage.mealIngredients')}
                value={mealIngredients}
                onChange={(e) => setMealIngredients(e.target.value)}
                placeholder={t('extraUi.placeholders.mealIngredients')}
              />
              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" disabled={!mealTitle.trim()}>
                  <Plus className="h-4 w-4" />
                  <span>{t('common.add')}</span>
                </Button>
              </div>
            </form>
          </Card>

          {meals.length === 0 ? (
            <EmptyState title={t('homePage.noMeals')} description={t('homePage.mealsTab')} />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {meals.map((meal) => (
                <Card key={meal.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{meal.data.title}</h3>
                      <p className="text-xs text-[var(--text-muted)]">
                        {meal.data.dateIso} · {t(`homePage.meals.${meal.data.mealType}`)}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" onClick={() => void deleteMealPlan(user.uid, meal.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {meal.data.ingredients.length > 0 && (
                    <>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {meal.data.ingredients.join(', ')}
                      </p>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleSendIngredientsToGrocery(meal)}
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        <span>{t('homePage.addIngredientsToGrocery')}</span>
                      </Button>
                    </>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'bills' && (
        <div className="space-y-4">
          {homeBills.length === 0 ? (
            <EmptyState title={t('homePage.noLinkedBills')} description={t('homePage.billsHint')} />
          ) : (
            <div className="space-y-2.5">
              {homeBills.map((bill) => (
                <Card key={bill.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{bill.data.title}</p>
                    <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                      {bill.data.dueDate} ·{' '}
                      {formatCurrencyMinor(
                        bill.data.amountMinor,
                        bill.data.currency,
                        profile.locale,
                        profile.numeralSystem
                      )}
                    </p>
                  </div>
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
                </Card>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
