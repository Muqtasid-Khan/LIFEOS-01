import DOMPurify from 'dompurify';
import { useEffect, useMemo, useState } from 'react';
import { Lock, Pin, Plus, Search, Trash2, Unlock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { NoteType } from '../../../shared/constants.ts';
import type { NoteItemInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { saveSecurityPinSettings, type WithId } from '../../lib/db.ts';
import { createNote, deleteNote, subscribeNotes, updateNote } from '../../lib/dbCollections.ts';
import { generateSaltHex, hashPinWithSalt } from '../../lib/financeCalc.ts';

const REFLECTION_PROMPTS = [
  'What mattered most today?',
  'One small win I am grateful for:',
  'What can wait until tomorrow without stress?',
];

export function NotesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { securityPins } = useUser();
  const { showToast } = useToast();

  const [notes, setNotes] = useState<Array<WithId<NoteItemInput>>>([]);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<'all' | 'note' | 'journal'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Optional Journal PIN lock state
  const [journalUnlocked, setJournalUnlocked] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [newPin, setNewPin] = useState('');

  // Editor state
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [entryType, setEntryType] = useState<NoteType>('note');
  const [mood, setMood] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [content, setContent] = useState('');
  const [dateIso, setDateIso] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (!user) return;
    return subscribeNotes(user.uid, (rows) => {
      setNotes(rows);
      setReady(true);
    });
  }, [user]);

  const hasJournalPin = Boolean(securityPins?.journalPinHash);
  const needsPinUnlock = tab === 'journal' && hasJournalPin && !journalUnlocked;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (tab === 'note' && n.data.entryType !== 'note') return false;
        if (tab === 'journal' && n.data.entryType !== 'journal') return false;
        if (hasJournalPin && !journalUnlocked && n.data.entryType === 'journal') return false;
        if (q) {
          const hay = `${n.data.title} ${n.data.tags.join(' ')} ${n.data.mood}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.data.pinned) - Number(a.data.pinned));
  }, [notes, tab, searchQuery, hasJournalPin, journalUnlocked]);

  if (!user || !ready) return <PageSkeleton />;

  const openCreate = (type: NoteType, promptText?: string) => {
    setEditingId(null);
    setTitle('');
    setEntryType(type);
    setMood('');
    setTagsRaw('');
    setContent(promptText ? `${promptText}\n\n` : '');
    setDateIso(new Date().toISOString().slice(0, 10));
    setShowEditor(true);
  };

  const openEdit = (item: WithId<NoteItemInput>) => {
    setEditingId(item.id);
    setTitle(item.data.title);
    setEntryType(item.data.entryType);
    setMood(item.data.mood);
    setTagsRaw(item.data.tags.join(', '));
    setContent(item.data.contentHtml);
    setDateIso(item.data.dateIso);
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const sanitized = DOMPurify.sanitize(content, { ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'p', 'br', 'ul', 'ol', 'li'] });
    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);

    if (editingId) {
      const existing = notes.find((n) => n.id === editingId);
      await updateNote(user.uid, editingId, {
        title: title.trim(),
        contentHtml: sanitized,
        entryType,
        mood: mood.trim(),
        tags,
        dateIso,
        pinned: existing?.data.pinned ?? false,
        isDemo: existing?.data.isDemo ?? false,
      });
    } else {
      await createNote(user.uid, {
        title: title.trim(),
        contentHtml: sanitized,
        entryType,
        mood: mood.trim(),
        tags,
        dateIso,
        pinned: false,
        isDemo: false,
      });
    }
    setShowEditor(false);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!securityPins?.journalPinHash || !securityPins.pinSalt) return;
    const hashed = await hashPinWithSalt(pinEntry, securityPins.pinSalt);
    if (hashed === securityPins.journalPinHash) {
      setJournalUnlocked(true);
      setPinEntry('');
    } else {
      showToast({ message: t('notesPage.wrongPin'), variant: 'error' });
    }
  };

  const handleSetOrClearPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!securityPins) return;
    const cleaned = newPin.trim();
    if (!cleaned) {
      await saveSecurityPinSettings(user.uid, {
        ...securityPins,
        journalPinHash: null,
      });
      setJournalUnlocked(false);
      setShowPinSetup(false);
      showToast({ message: t('notesPage.pinRemoved'), variant: 'success' });
      return;
    }
    const salt = securityPins.pinSalt || generateSaltHex();
    const hashed = await hashPinWithSalt(cleaned, salt);
    await saveSecurityPinSettings(user.uid, {
      ...securityPins,
      pinSalt: salt,
      journalPinHash: hashed,
    });
    setJournalUnlocked(true);
    setNewPin('');
    setShowPinSetup(false);
    showToast({ message: t('notesPage.pinSaved'), variant: 'success' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.notes')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">{t('notesPage.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowPinSetup(true)}>
            {hasJournalPin ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            <span>{t('notesPage.journalLockBtn')}</span>
          </Button>
          <Button size="sm" variant="secondary" onClick={() => openCreate('journal', REFLECTION_PROMPTS[0])}>
            <Plus className="h-4 w-4" />
            <span>{t('notesPage.newJournal')}</span>
          </Button>
          <Button size="sm" onClick={() => openCreate('note')}>
            <Plus className="h-4 w-4" />
            <span>{t('notesPage.newNote')}</span>
          </Button>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          {(['all', 'note', 'journal'] as const).map((tKey) => (
            <button
              key={tKey}
              type="button"
              onClick={() => setTab(tKey)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === tKey
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t(`notesPage.tabs.${tKey}`)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('common.search')}
            className="min-h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] ps-9 pe-3 text-sm text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-sage)]/25"
          />
        </div>
      </div>

      {/* Journal PIN Gate */}
      {needsPinUnlock ? (
        <Card className="max-w-md space-y-4">
          <h2 className="text-base font-semibold">{t('notesPage.journalLockedTitle')}</h2>
          <p className="text-xs text-[var(--text-secondary)]">{t('notesPage.journalLockedDesc')}</p>
          <form onSubmit={(e) => void handleUnlockPin(e)} className="flex gap-2">
            <Input
              type="password"
              value={pinEntry}
              onChange={(e) => setPinEntry(e.target.value)}
              placeholder={t('notesPage.enterPinPlaceholder')}
              required
            />
            <Button type="submit">{t('notesPage.unlockBtn')}</Button>
          </form>
        </Card>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={t('notesPage.emptyTitle')}
          description={t('notesPage.emptyDesc')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((item) => {
            const safeHtml = DOMPurify.sanitize(item.data.contentHtml);
            return (
              <Card key={item.id} className="flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="text-start font-display text-base font-semibold text-[var(--text-primary)] hover:underline cursor-pointer"
                    >
                      {item.data.title}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={t('notesPage.pinToggle')}
                        onClick={() =>
                          void updateNote(user.uid, item.id, { ...item.data, pinned: !item.data.pinned })
                        }
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          item.data.pinned ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        onClick={() => void deleteNote(user.uid, item.id)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {item.data.entryType} · {item.data.dateIso}
                    {item.data.mood ? ` · ${item.data.mood}` : ''}
                    {item.data.tags.length > 0 ? ` · ${item.data.tags.join(', ')}` : ''}
                  </p>
                  <div
                    className="prose prose-sm max-w-none text-sm text-[var(--text-secondary)] whitespace-pre-wrap line-clamp-4"
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Note/Journal Editor Dialog */}
      <Dialog
        open={showEditor}
        onClose={() => setShowEditor(false)}
        title={editingId ? t('common.edit') : t('notesPage.newNote')}
      >
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <Input label={t('tasksPage.titleLabel')} value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('notesPage.typeLabel')} value={entryType} onChange={(e) => setEntryType(e.target.value as NoteType)}>
              <option value="note">{t('notesPage.tabs.note')}</option>
              <option value="journal">{t('notesPage.tabs.journal')}</option>
            </Select>
            <Input type="date" label={t('calendarPage.dateLabel')} value={dateIso} onChange={(e) => setDateIso(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label={t('notesPage.moodLabel')} value={mood} onChange={(e) => setMood(e.target.value)} placeholder={t('extraUi.placeholders.mood')} />
            <Input label={t('notesPage.tagsLabel')} value={tagsRaw} onChange={(e) => setTagsRaw(e.target.value)} placeholder={t('extraUi.placeholders.tags')} />
          </div>
          <Textarea label={t('notesPage.contentLabel')} rows={6} value={content} onChange={(e) => setContent(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowEditor(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Dialog>

      {/* Journal Lock PIN Dialog */}
      <Dialog
        open={showPinSetup}
        onClose={() => setShowPinSetup(false)}
        title={t('notesPage.journalLockBtn')}
      >
        <form onSubmit={(e) => void handleSetOrClearPin(e)} className="space-y-4">
          <p className="text-xs text-[var(--text-secondary)]">{t('notesPage.pinConvenienceNote')}</p>
          <Input
            type="password"
            label={t('notesPage.newPinLabel')}
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder={hasJournalPin ? t('notesPage.leaveBlankRemovePin') : '4–12 digits'}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowPinSetup(false)}>{t('common.cancel')}</Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
