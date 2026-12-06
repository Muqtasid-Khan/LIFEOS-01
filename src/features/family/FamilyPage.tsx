import { useEffect, useState } from 'react';
import { Award, BookOpen, Check, Lock, Plus, ShieldCheck, Star, Trash2, UserPlus, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CHILD_AGE_BANDS, type ChildAgeBand } from '../../../shared/constants.ts';
import type {
  ChildReadingLogInput,
  ChildRewardInput,
  ChildTaskInput,
  FamilyChildProfileInput,
  FamilyGroupInput,
  FamilyMemberInput,
  FamilySharedItemInput,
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
import type { WithId } from '../../lib/db.ts';
import {
  createChildReadingLog,
  createChildReward,
  createChildTask,
  createFamilyChild,
  createFamilyGroup,
  createFamilyInviteRecord,
  createFamilySharedItem,
  deleteFamilySharedItem,
  redeemFamilyInvite,
  subscribeChildReadingLogs,
  subscribeChildRewards,
  subscribeChildTasks,
  subscribeFamilyChildren,
  subscribeFamilyMembers,
  subscribeFamilySharedItems,
  subscribeUserFamilies,
  toggleChildTask,
  toggleFamilySharedItem,
  updateChildRewardStatus,
  updateFamilyChildStars,
} from '../../lib/dbCollections.ts';
import { generateSaltHex, hashPinWithSalt } from '../../lib/financeCalc.ts';

function ChildModeOverlay({
  familyId,
  child,
  onExit,
}: {
  familyId: string;
  child: WithId<FamilyChildProfileInput>;
  onExit: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<Array<WithId<ChildTaskInput>>>([]);
  const [rewards, setRewards] = useState<Array<WithId<ChildRewardInput>>>([]);
  const [readingLogs, setReadingLogs] = useState<Array<WithId<ChildReadingLogInput>>>([]);
  const [bookTitle, setBookTitle] = useState('');
  const [minutesRead, setMinutesRead] = useState('15');
  const [exitPinInput, setExitPinInput] = useState('');
  const [showExitPinDialog, setShowExitPinDialog] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const unsubs = [
      subscribeChildTasks(familyId, child.id, setTasks),
      subscribeChildRewards(familyId, child.id, setRewards),
      subscribeChildReadingLogs(familyId, child.id, setReadingLogs),
    ];
    return () => unsubs.forEach((u) => u());
  }, [familyId, child.id]);

  const handleToggleRoutine = async (task: WithId<ChildTaskInput>) => {
    const nextDone = !task.data.completedToday;
    await toggleChildTask(familyId, child.id, task.id, nextDone, todayIso);
    const delta = nextDone ? task.data.starsReward : -task.data.starsReward;
    await updateFamilyChildStars(familyId, child.id, child.data.stars + delta);
    showToast({
      message: nextDone
        ? t('familyPage.earnedStars', { stars: task.data.starsReward })
        : t('common.saved'),
      variant: 'success',
    });
  };

  const handleRequestExit = () => {
    if (child.data.pinHash) {
      setShowExitPinDialog(true);
    } else {
      onExit();
    }
  };

  const verifyExitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!child.data.pinHash) {
      onExit();
      return;
    }
    const [salt, expected] = child.data.pinHash.split(':');
    const hashed = await hashPinWithSalt(exitPinInput.trim(), salt || '');
    if (hashed === expected) {
      setShowExitPinDialog(false);
      onExit();
    } else {
      showToast({ message: t('notesPage.wrongPin'), variant: 'error' });
    }
  };

  return (
    <div
      data-child-mode="true"
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-canvas)] p-5 md:p-8"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold text-white"
              style={{ backgroundColor: child.data.avatarColor }}
            >
              {child.data.firstNameOrNickname.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
                {t('familyPage.childHello', { name: child.data.firstNameOrNickname })}
              </h1>
              <p className="text-xs text-[var(--text-muted)]">
                {t('familyPage.childSafeBadge')} ·{' '}
                <span className="font-semibold text-[var(--status-warning)]">
                  ★ {child.data.stars} {t('familyPage.starsLabel')}
                </span>
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={handleRequestExit}>
            <Lock className="h-4 w-4" />
            <span>{t('familyPage.exitChildMode')}</span>
          </Button>
        </div>

        {child.data.screenTimeScheduleNote && (
          <Card className="text-sm text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--text-primary)]">{t('familyPage.screenTimeLabel')}: </span>
            {child.data.screenTimeScheduleNote}
          </Card>
        )}

        {/* Daily Routines */}
        <Card className="space-y-4">
          <h2 className="font-display text-xl font-semibold">{t('familyPage.childRoutinesTitle')}</h2>
          {tasks.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">{t('familyPage.noChildTasks')}</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => void handleToggleRoutine(task)}
                  className={`flex min-h-16 items-center justify-between gap-3 rounded-xl border p-4 text-start transition-colors cursor-pointer ${
                    task.data.completedToday
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div>
                    <p className="text-base font-semibold text-[var(--text-primary)]">{task.data.title}</p>
                    <p className="text-xs text-[var(--text-muted)]">★ +{task.data.starsReward}</p>
                  </div>
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-hairline)]">
                    {task.data.completedToday && <Check className="h-4 w-4 text-[var(--accent-text)]" />}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        {/* Reading Log & Rewards */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent-text)]" />
              <h2 className="font-display text-lg font-semibold">{t('familyPage.readingLogTitle')}</h2>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bookTitle.trim()) return;
                await createChildReadingLog(
                  familyId,
                  child.id,
                  bookTitle.trim(),
                  Math.max(1, Number(minutesRead) || 15),
                  todayIso
                );
                setBookTitle('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="flex flex-col gap-2"
            >
              <Input
                value={bookTitle}
                onChange={(e) => setBookTitle(e.target.value)}
                placeholder={t('familyPage.bookPlaceholder')}
              />
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="1"
                  max="600"
                  value={minutesRead}
                  onChange={(e) => setMinutesRead(e.target.value)}
                  placeholder="15"
                />
                <Button type="submit" disabled={!bookTitle.trim()}>
                  <Plus className="h-4 w-4" />
                  <span>{t('common.add')}</span>
                </Button>
              </div>
            </form>
            <ul className="divide-y divide-[var(--border-hairline)] text-sm">
              {readingLogs.slice(0, 5).map((r) => (
                <li key={r.id} className="flex justify-between py-2">
                  <span>{r.data.bookTitle}</span>
                  <span className="font-mono-tabular text-xs text-[var(--text-muted)]">{r.data.minutesRead}m</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-[var(--status-warning)]" />
              <h2 className="font-display text-lg font-semibold">{t('familyPage.rewardsTitle')}</h2>
            </div>
            {rewards.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">{t('familyPage.noRewards')}</p>
            ) : (
              <div className="space-y-2">
                {rewards.map((rew) => (
                  <div
                    key={rew.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold">{rew.data.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        ★ {rew.data.starCost} · {rew.data.status}
                      </p>
                    </div>
                    {rew.data.status === 'available' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={child.data.stars < rew.data.starCost}
                        onClick={() =>
                          void updateChildRewardStatus(familyId, child.id, rew.id, 'requested')
                        }
                      >
                        {t('familyPage.requestReward')}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <Dialog
        open={showExitPinDialog}
        onClose={() => setShowExitPinDialog(false)}
        title={t('familyPage.guardianPinPrompt')}
      >
        <form onSubmit={(e) => void verifyExitPin(e)} className="space-y-4">
          <Input
            type="password"
            inputMode="numeric"
            value={exitPinInput}
            onChange={(e) => setExitPinInput(e.target.value)}
            placeholder={t('notesPage.enterPin')}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowExitPinDialog(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('familyPage.exitChildMode')}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export function FamilyPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile } = useUser();
  const { showToast } = useToast();

  const [families, setFamilies] = useState<Array<WithId<FamilyGroupInput>>>([]);
  const [selectedFamilyId, setSelectedFamilyId] = useState<string | null>(null);
  const [members, setMembers] = useState<Array<WithId<FamilyMemberInput>>>([]);
  const [sharedItems, setSharedItems] = useState<Array<WithId<FamilySharedItemInput>>>([]);
  const [children, setChildren] = useState<Array<WithId<FamilyChildProfileInput>>>([]);
  const [ready, setReady] = useState(false);

  // Create / Join family
  const [newFamilyName, setNewFamilyName] = useState('');
  const [joinFamilyId, setJoinFamilyId] = useState('');
  const [joinCode, setJoinCode] = useState('');

  // Invite generation
  const [inviteRole, setInviteRole] = useState<'guardian' | 'adult' | 'teen'>('adult');
  const [generatedInvite, setGeneratedInvite] = useState<{ familyId: string; code: string } | null>(null);

  // Shared item form
  const [sharedKind, setSharedKind] = useState<'event' | 'chore' | 'grocery' | 'meal'>('chore');
  const [sharedTitle, setSharedTitle] = useState('');
  const [sharedAssignee, setSharedAssignee] = useState('');
  const [sharedDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Child creation dialog
  const [showAddChild, setShowAddChild] = useState(false);
  const [childName, setChildName] = useState('');
  const [childAgeBand, setChildAgeBand] = useState<ChildAgeBand>('6-9');
  const [childConsent, setChildConsent] = useState(false);
  const [childPin, setChildPin] = useState('');
  const [childScreenNote, setChildScreenNote] = useState('');

  // Guardian management for a selected child + Child Mode trigger
  const [activeChildMode, setActiveChildMode] = useState<WithId<FamilyChildProfileInput> | null>(null);
  const [managingChild, setManagingChild] = useState<WithId<FamilyChildProfileInput> | null>(null);
  const [childTaskTitle, setChildTaskTitle] = useState('');
  const [childTaskStars, setChildTaskStars] = useState('2');
  const [childRewardTitle, setChildRewardTitle] = useState('');
  const [childRewardCost, setChildRewardCost] = useState('10');

  useEffect(() => {
    if (!user) return;
    return subscribeUserFamilies(user.uid, (rows) => {
      setFamilies(rows);
      if (rows.length > 0 && !selectedFamilyId) {
        setSelectedFamilyId(rows[0].id);
      }
      setReady(true);
    });
  }, [user, selectedFamilyId]);

  const activeFamily = families.find((f) => f.id === selectedFamilyId) ?? null;
  const currentMember = user ? members.find((m) => m.id === user.uid) ?? null : null;
  const isGuardianOrOwner = Boolean(
    user &&
      activeFamily &&
      (activeFamily.data.ownerUid === user.uid ||
        currentMember?.data.role === 'owner' ||
        currentMember?.data.role === 'guardian')
  );

  useEffect(() => {
    if (!selectedFamilyId) {
      setMembers([]);
      setSharedItems([]);
      setChildren([]);
      return;
    }
    const unsubs = [
      subscribeFamilyMembers(selectedFamilyId, setMembers),
      subscribeFamilySharedItems(selectedFamilyId, setSharedItems),
    ];
    return () => unsubs.forEach((u) => u());
  }, [selectedFamilyId]);

  useEffect(() => {
    if (!selectedFamilyId || !isGuardianOrOwner) {
      setChildren([]);
      return;
    }
    return subscribeFamilyChildren(selectedFamilyId, setChildren);
  }, [selectedFamilyId, isGuardianOrOwner]);

  if (!user || !profile || !ready) return <PageSkeleton />;

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFamilyName.trim()) return;
    const id = await createFamilyGroup(user.uid, profile.displayName, newFamilyName.trim());
    setSelectedFamilyId(id);
    setNewFamilyName('');
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinFamilyId.trim() || !joinCode.trim()) return;
    try {
      await redeemFamilyInvite(joinFamilyId.trim(), joinCode.trim(), user.uid, profile.displayName);
      setSelectedFamilyId(joinFamilyId.trim());
      setJoinFamilyId('');
      setJoinCode('');
      showToast({ message: t('familyPage.joinedToast'), variant: 'success' });
    } catch (err) {
      showToast({
        message: err instanceof Error ? err.message : t('auth.errors.generic'),
        variant: 'error',
      });
    }
  };

  const handleGenerateInvite = async () => {
    if (!activeFamily) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/family/invite', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        familyId: activeFamily.id,
        targetRole: inviteRole,
      }),
    });
    if (!res.ok) {
      showToast({ message: t('pages.errorDesc'), variant: 'error' });
      return;
    }
    const data = (await res.json()) as {
      inviteCode: string;
      expiresAtMs: number;
      signature: string;
    };
    await createFamilyInviteRecord(activeFamily.id, data.inviteCode, {
      familyName: activeFamily.data.name,
      createdByUid: user.uid,
      targetRole: inviteRole,
      expiresAtMs: data.expiresAtMs,
      used: false,
      usedByUid: null,
      signature: data.signature,
    });
    setGeneratedInvite({ familyId: activeFamily.id, code: data.inviteCode });
    showToast({ message: t('familyPage.inviteReadyToast'), variant: 'success' });
  };

  const handleAddChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFamily || !childName.trim() || !childConsent) return;
    let pinHash: string | null = null;
    if (childPin.trim().length >= 4) {
      const salt = generateSaltHex(8);
      const hash = await hashPinWithSalt(childPin.trim(), salt);
      pinHash = `${salt}:${hash}`;
    }
    await createFamilyChild(activeFamily.id, {
      firstNameOrNickname: childName.trim(),
      ageBand: childAgeBand,
      guardianConsentAtIso: new Date().toISOString(),
      stars: 0,
      avatarColor: '#183D32',
      pinHash,
      screenTimeScheduleNote: childScreenNote.trim(),
    });
    setChildName('');
    setChildPin('');
    setChildScreenNote('');
    setChildConsent(false);
    setShowAddChild(false);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  if (activeChildMode && activeFamily) {
    return (
      <ChildModeOverlay
        familyId={activeFamily.id}
        child={activeChildMode}
        onExit={() => setActiveChildMode(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.family')}</h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('modules.family.description')}</p>
      </div>

      {/* Create or Join Family Group */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="font-display text-base font-semibold">{t('familyPage.createFamilyTitle')}</h2>
          <form onSubmit={(e) => void handleCreateFamily(e)} className="flex gap-2">
            <Input
              value={newFamilyName}
              onChange={(e) => setNewFamilyName(e.target.value)}
              placeholder={t('familyPage.familyNamePlaceholder')}
              maxLength={100}
            />
            <Button type="submit" disabled={!newFamilyName.trim()}>
              <Plus className="h-4 w-4" />
              <span>{t('common.add')}</span>
            </Button>
          </form>
        </Card>

        <Card className="space-y-3">
          <h2 className="font-display text-base font-semibold">{t('familyPage.joinFamilyTitle')}</h2>
          <form onSubmit={(e) => void handleJoinFamily(e)} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Input
              value={joinFamilyId}
              onChange={(e) => setJoinFamilyId(e.target.value)}
              placeholder={t('familyPage.familyIdPlaceholder')}
            />
            <Input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder={t('familyPage.inviteCodePlaceholder')}
            />
            <Button type="submit" variant="secondary" disabled={!joinFamilyId.trim() || !joinCode.trim()}>
              <UserPlus className="h-4 w-4" />
              <span>{t('familyPage.joinBtn')}</span>
            </Button>
          </form>
        </Card>
      </div>

      {!activeFamily ? (
        <EmptyState title={t('familyPage.noFamilyYet')} description={t('modules.family.description')} />
      ) : (
        <>
          {/* Family Selector */}
          {families.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {families.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFamilyId(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    f.id === activeFamily.id
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                      : 'border border-[var(--border-hairline)]'
                  }`}
                >
                  {f.data.name}
                </button>
              ))}
            </div>
          )}

          {/* Members & Invite Generation */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">
                  {activeFamily.data.name} · {t('familyPage.membersTitle')}
                </h2>
                <Users className="h-4 w-4 text-[var(--text-muted)]" />
              </div>
              <ul className="divide-y divide-[var(--border-hairline)] text-sm">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center justify-between py-2">
                    <span className="font-medium">{m.data.displayName}</span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {t(`extraUi.familyRoles.${m.data.role}`)}
                    </span>
                  </li>
                ))}
              </ul>

              {isGuardianOrOwner && (
                <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">{t('familyPage.inviteTitle')}</p>
                  <div className="flex flex-wrap gap-2">
                    <Select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
                    >
                      <option value="guardian">{t('extraUi.familyRoles.guardian')}</option>
                      <option value="adult">{t('extraUi.familyRoles.adult')}</option>
                      <option value="teen">{t('extraUi.familyRoles.teen')}</option>
                    </Select>
                    <Button size="sm" variant="secondary" onClick={() => void handleGenerateInvite()}>
                      {t('familyPage.generateInvite')}
                    </Button>
                  </div>
                  {generatedInvite && (
                    <div className="rounded-lg bg-[var(--bg-subtle)] p-3 text-xs font-mono-tabular space-y-1">
                      <p>{t('familyPage.familyIdPlaceholder')}: {generatedInvite.familyId}</p>
                      <p>{t('familyPage.inviteCodePlaceholder')}: {generatedInvite.code}</p>
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* Shared Household Board */}
            <Card className="space-y-3">
              <h2 className="font-display text-base font-semibold">{t('familyPage.sharedBoardTitle')}</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!sharedTitle.trim()) return;
                  await createFamilySharedItem(activeFamily.id, {
                    createdByUid: user.uid,
                    kind: sharedKind,
                    title: sharedTitle.trim(),
                    dateIso: sharedDate || null,
                    assignedToName: sharedAssignee.trim(),
                    done: false,
                    notes: '',
                  });
                  setSharedTitle('');
                  setSharedAssignee('');
                }}
                className="grid grid-cols-1 gap-2 sm:grid-cols-4"
              >
                <Select
                  value={sharedKind}
                  onChange={(e) => setSharedKind(e.target.value as typeof sharedKind)}
                >
                  <option value="chore">{t('extraUi.sharedKinds.chore')}</option>
                  <option value="grocery">{t('extraUi.sharedKinds.grocery')}</option>
                  <option value="meal">{t('extraUi.sharedKinds.meal')}</option>
                  <option value="event">{t('extraUi.sharedKinds.event')}</option>
                </Select>
                <Input
                  value={sharedTitle}
                  onChange={(e) => setSharedTitle(e.target.value)}
                  placeholder={t('tasksPage.titleLabel')}
                />
                <Input
                  value={sharedAssignee}
                  onChange={(e) => setSharedAssignee(e.target.value)}
                  placeholder={t('homePage.assigneePlaceholder')}
                />
                <Button type="submit" disabled={!sharedTitle.trim()}>
                  <Plus className="h-4 w-4" />
                </Button>
              </form>

              <ul className="divide-y divide-[var(--border-hairline)] text-sm">
                {sharedItems.map((item) => {
                  const canManageItem = isGuardianOrOwner || item.data.createdByUid === user.uid;
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                      <label className={`flex flex-1 items-center gap-2.5 ${canManageItem ? 'cursor-pointer' : 'cursor-default'}`}>
                        <input
                          type="checkbox"
                          checked={item.data.done}
                          disabled={!canManageItem}
                          onChange={() => void toggleFamilySharedItem(activeFamily.id, item.id, !item.data.done)}
                          className="h-4 w-4 accent-[var(--accent-primary)] disabled:opacity-50"
                        />
                        <span className={item.data.done ? 'line-through text-[var(--text-muted)]' : ''}>
                          {item.data.title}
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">
                          · {t(`extraUi.sharedKinds.${item.data.kind}`)}
                          {item.data.assignedToName ? ` · ${item.data.assignedToName}` : ''}
                        </span>
                      </label>
                      {canManageItem && (
                        <button
                          type="button"
                          onClick={() => void deleteFamilySharedItem(activeFamily.id, item.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          {/* Supervised Child Profiles & PIN-Protected Child Mode (Guardian/Owner Only) */}
          {isGuardianOrOwner && (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-semibold">{t('familyPage.childrenTitle')}</h2>
                  <p className="text-xs text-[var(--text-muted)]">{t('familyPage.childPrivacyNote')}</p>
                </div>
                <Button size="sm" variant="primary" onClick={() => setShowAddChild(true)}>
                  <ShieldCheck className="h-4 w-4" />
                  <span>{t('familyPage.addChildProfile')}</span>
                </Button>
              </div>

              {children.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">{t('familyPage.noChildren')}</p>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {children.map((child) => (
                    <div
                      key={child.id}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/35 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-base font-semibold">{child.data.firstNameOrNickname}</p>
                          <p className="text-xs text-[var(--text-muted)]">
                            {t('familyPage.ageBandLabel')}: {child.data.ageBand} · ★ {child.data.stars} · AI Disabled
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setManagingChild(child)}
                          >
                            {t('familyPage.manageChild')}
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setActiveChildMode(child)}
                          >
                            <Star className="h-3.5 w-3.5" />
                            <span>{t('familyPage.launchChildMode')}</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* Add Child Dialog */}
      <Dialog
        open={showAddChild}
        onClose={() => setShowAddChild(false)}
        title={t('familyPage.addChildProfile')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowAddChild(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" form="add-child-form" disabled={!childName.trim() || !childConsent}>
              {t('common.save')}
            </Button>
          </div>
        }
      >
        <form id="add-child-form" onSubmit={(e) => void handleAddChild(e)} className="space-y-3">
          <Input
            label={t('familyPage.childFirstName')}
            value={childName}
            onChange={(e) => setChildName(e.target.value)}
            maxLength={60}
            required
          />
          <Select
            label={t('familyPage.ageBandLabel')}
            value={childAgeBand}
            onChange={(e) => setChildAgeBand(e.target.value as ChildAgeBand)}
          >
            {CHILD_AGE_BANDS.map((ab) => (
              <option key={ab} value={ab}>
                {ab}
              </option>
            ))}
          </Select>
          <Input
            type="password"
            inputMode="numeric"
            label={t('familyPage.childExitPinLabel')}
            value={childPin}
            onChange={(e) => setChildPin(e.target.value)}
            placeholder={t('extraUi.placeholders.pinDigits')}
          />
          <Input
            label={t('familyPage.screenTimeLabel')}
            value={childScreenNote}
            onChange={(e) => setChildScreenNote(e.target.value)}
            placeholder={t('extraUi.placeholders.screenTime')}
          />
          <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={childConsent}
              onChange={(e) => setChildConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
              required
            />
            <span>{t('familyPage.guardianConsentCheckbox')}</span>
          </label>
        </form>
      </Dialog>

      {/* Guardian Child Routine & Reward Setup Dialog */}
      {managingChild && activeFamily && (
        <Dialog
          open={Boolean(managingChild)}
          onClose={() => setManagingChild(null)}
          title={`${managingChild.data.firstNameOrNickname} · ${t('familyPage.manageChild')}`}
        >
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!childTaskTitle.trim()) return;
                await createChildTask(
                  activeFamily.id,
                  managingChild.id,
                  childTaskTitle.trim(),
                  Math.max(1, Math.min(20, Number(childTaskStars) || 2))
                );
                setChildTaskTitle('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="space-y-2 border-b border-[var(--border-hairline)] pb-3"
            >
              <p className="text-xs font-semibold text-[var(--text-muted)]">{t('familyPage.addRoutineTask')}</p>
              <div className="flex gap-2">
                <Input
                  value={childTaskTitle}
                  onChange={(e) => setChildTaskTitle(e.target.value)}
                  placeholder={t('extraUi.placeholders.childTask')}
                />
                <Input
                  type="number"
                  min="1"
                  max="20"
                  value={childTaskStars}
                  onChange={(e) => setChildTaskStars(e.target.value)}
                  className="w-20"
                />
                <Button type="submit" disabled={!childTaskTitle.trim()}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!childRewardTitle.trim()) return;
                await createChildReward(
                  activeFamily.id,
                  managingChild.id,
                  childRewardTitle.trim(),
                  Math.max(1, Number(childRewardCost) || 10)
                );
                setChildRewardTitle('');
                showToast({ message: t('common.saved'), variant: 'success' });
              }}
              className="space-y-2"
            >
              <p className="text-xs font-semibold text-[var(--text-muted)]">{t('familyPage.addRewardItem')}</p>
              <div className="flex gap-2">
                <Input
                  value={childRewardTitle}
                  onChange={(e) => setChildRewardTitle(e.target.value)}
                  placeholder={t('extraUi.placeholders.childReward')}
                />
                <Input
                  type="number"
                  min="1"
                  max="1000"
                  value={childRewardCost}
                  onChange={(e) => setChildRewardCost(e.target.value)}
                  className="w-20"
                />
                <Button type="submit" disabled={!childRewardTitle.trim()}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </div>
        </Dialog>
      )}
    </div>
  );
}
