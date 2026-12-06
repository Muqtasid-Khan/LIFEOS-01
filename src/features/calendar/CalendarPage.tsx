import { useEffect, useMemo, useState } from 'react';
import { addDays, endOfMonth, endOfWeek, format, startOfMonth, startOfWeek, subDays, addMonths, subMonths } from 'date-fns';
import { AlertTriangle, ChevronLeft, ChevronRight, Plus, Repeat, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { CalendarEventInput, CalendarInput, TaskItemInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { useUser } from '../../app/UserContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Dialog } from '../../components/ui/Dialog.tsx';
import { EmptyState } from '../../components/ui/EmptyState.tsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { subscribeTasks, type WithId } from '../../lib/db.ts';
import {
  createCalendar,
  createEvent,
  deleteEvent,
  subscribeCalendars,
  subscribeEvents,
  updateCalendar,
  updateEvent,
} from '../../lib/dbCollections.ts';
import { formatHijriDate, getIntlLocale } from '../../lib/formatting.ts';
import { buildRRuleString, expandEventInstances, type ExpandedCalendarEvent } from '../../lib/recurrence.ts';
import { blocksOverlap, hhmmToMinutes } from '../../lib/scheduleEngine.ts';

type CalendarView = 'month' | 'week' | 'day' | 'agenda' | 'year';

const CALENDAR_COLORS = ['#183D32', '#9A7B4F', '#3A6B5C', '#6B4C6E', '#8F3A32'];

export function CalendarPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { profile, spiritual } = useUser();
  const { showToast } = useToast();

  const [calendars, setCalendars] = useState<Array<WithId<CalendarInput>>>([]);
  const [events, setEvents] = useState<Array<WithId<CalendarEventInput>>>([]);
  const [tasks, setTasks] = useState<Array<WithId<TaskItemInput>>>([]);
  const [ready, setReady] = useState(false);

  const [view, setView] = useState<CalendarView>('week');
  const [cursorDate, setCursorDate] = useState(() => new Date());

  const [showEventDialog, setShowEventDialog] = useState(false);
  const [showCalDialog, setShowCalDialog] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  // Event form state
  const [evTitle, setEvTitle] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evCalendarId, setEvCalendarId] = useState('');
  const [evDate, setEvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evStartTime, setEvStartTime] = useState('09:00');
  const [evEndTime, setEvEndTime] = useState('10:00');
  const [evAllDay, setEvAllDay] = useState(false);
  const [evLocation, setEvLocation] = useState('');
  const [evRecurrenceFreq, setEvRecurrenceFreq] = useState<'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY'>('NONE');
  const [evRecurrenceInterval, setEvRecurrenceInterval] = useState(1);
  const [evRecurrenceUntil, setEvRecurrenceUntil] = useState('');

  // New calendar form
  const [newCalName, setNewCalName] = useState('');
  const [newCalColor, setNewCalColor] = useState(CALENDAR_COLORS[0]);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeCalendars(user.uid, (cals) => {
        setCalendars(cals);
        if (cals.length > 0 && !evCalendarId) {
          setEvCalendarId(cals[0].id);
        }
        setReady(true);
      }),
      subscribeEvents(user.uid, setEvents),
      subscribeTasks(user.uid, setTasks),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user, evCalendarId]);

  const { rangeStartIso, rangeEndIso, dayList } = useMemo(() => {
    const ws = (profile?.weekStart ?? 1) as 0 | 1 | 6;
    if (view === 'day') {
      const iso = format(cursorDate, 'yyyy-MM-dd');
      return { rangeStartIso: iso, rangeEndIso: iso, dayList: [cursorDate] };
    }
    if (view === 'week') {
      const start = startOfWeek(cursorDate, { weekStartsOn: ws });
      const end = endOfWeek(cursorDate, { weekStartsOn: ws });
      const days: Date[] = [];
      for (let i = 0; i < 7; i++) days.push(addDays(start, i));
      return {
        rangeStartIso: format(start, 'yyyy-MM-dd'),
        rangeEndIso: format(end, 'yyyy-MM-dd'),
        dayList: days,
      };
    }
    if (view === 'agenda') {
      const start = cursorDate;
      const end = addDays(cursorDate, 13);
      const days: Date[] = [];
      for (let i = 0; i < 14; i++) days.push(addDays(start, i));
      return {
        rangeStartIso: format(start, 'yyyy-MM-dd'),
        rangeEndIso: format(end, 'yyyy-MM-dd'),
        dayList: days,
      };
    }
    // month or year
    const mStart = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: ws });
    const mEnd = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: ws });
    const days: Date[] = [];
    let cur = mStart;
    while (cur <= mEnd) {
      days.push(cur);
      cur = addDays(cur, 1);
    }
    return {
      rangeStartIso: format(mStart, 'yyyy-MM-dd'),
      rangeEndIso: format(mEnd, 'yyyy-MM-dd'),
      dayList: days,
    };
  }, [view, cursorDate, profile?.weekStart]);

  const visibleCalMap = useMemo(() => {
    const m = new Map<string, CalendarInput>();
    for (const c of calendars) {
      if (c.data.visible) m.set(c.id, c.data);
    }
    return m;
  }, [calendars]);

  const expandedInstances = useMemo(() => {
    const all: ExpandedCalendarEvent[] = [];
    for (const ev of events) {
      if (calendars.length > 0 && ev.data.calendarId && !visibleCalMap.has(ev.data.calendarId)) {
        continue;
      }
      all.push(...expandEventInstances(ev.id, ev.data, rangeStartIso, rangeEndIso));
    }
    return all.sort((a, b) => a.startIso.localeCompare(b.startIso));
  }, [events, calendars.length, visibleCalMap, rangeStartIso, rangeEndIso]);

  if (!user || !profile || !ready) {
    return <PageSkeleton />;
  }

  const unscheduledTasks = tasks.filter(
    (tItem) => tItem.data.status !== 'done' && !tItem.data.scheduledStart
  );

  const openNewEventDialog = (prefillDate?: string, prefillTitle?: string) => {
    setEditingEventId(null);
    setEvTitle(prefillTitle ?? '');
    setEvDesc('');
    setEvCalendarId(calendars[0]?.id ?? '');
    setEvDate(prefillDate ?? format(cursorDate, 'yyyy-MM-dd'));
    setEvStartTime('09:00');
    setEvEndTime('10:00');
    setEvAllDay(false);
    setEvLocation('');
    setEvRecurrenceFreq('NONE');
    setEvRecurrenceInterval(1);
    setEvRecurrenceUntil('');
    setShowEventDialog(true);
  };

  const openEditEventDialog = (inst: ExpandedCalendarEvent) => {
    const raw = events.find((e) => e.id === inst.eventId);
    if (!raw) return;
    setEditingEventId(raw.id);
    setEvTitle(raw.data.title);
    setEvDesc(raw.data.description);
    setEvCalendarId(raw.data.calendarId);
    setEvDate(raw.data.startIso.slice(0, 10));
    setEvStartTime(raw.data.startIso.slice(11, 16) || '09:00');
    setEvEndTime(raw.data.endIso.slice(11, 16) || '10:00');
    setEvAllDay(raw.data.allDay);
    setEvLocation(raw.data.location);
    setEvRecurrenceFreq('NONE');
    setShowEventDialog(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    let calId = evCalendarId || calendars[0]?.id;
    if (!calId) {
      calId = await createCalendar(user.uid, {
        name: 'Personal',
        color: '#183D32',
        visible: true,
        isDefault: true,
      });
    }
    const startIso = evAllDay ? evDate : `${evDate}T${evStartTime}`;
    const endIso = evAllDay ? evDate : `${evDate}T${evEndTime}`;
    const rrule =
      evRecurrenceFreq !== 'NONE'
        ? buildRRuleString({
            freq: evRecurrenceFreq,
            interval: Math.max(1, evRecurrenceInterval),
            untilIso: evRecurrenceUntil || undefined,
          })
        : null;

    if (editingEventId) {
      const existing = events.find((x) => x.id === editingEventId);
      await updateEvent(user.uid, editingEventId, {
        calendarId: calId,
        title: evTitle.trim(),
        description: evDesc,
        startIso,
        endIso,
        allDay: evAllDay,
        timeZone: profile.timeZone,
        rrule: existing?.data.rrule ?? rrule,
        exdates: existing?.data.exdates ?? [],
        overridesJson: existing?.data.overridesJson ?? '{}',
        location: evLocation,
        reminderMinutes: 15,
        linkedTaskId: existing?.data.linkedTaskId ?? null,
        isDemo: existing?.data.isDemo ?? false,
      });
    } else {
      await createEvent(user.uid, {
        calendarId: calId,
        title: evTitle.trim(),
        description: evDesc,
        startIso,
        endIso,
        allDay: evAllDay,
        timeZone: profile.timeZone,
        rrule,
        exdates: [],
        overridesJson: '{}',
        location: evLocation,
        reminderMinutes: 15,
        linkedTaskId: null,
        isDemo: false,
      });
    }
    setShowEventDialog(false);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleSkipOccurrence = async (inst: ExpandedCalendarEvent) => {
    const raw = events.find((e) => e.id === inst.eventId);
    if (!raw) return;
    if (!inst.isRecurring) {
      await deleteEvent(user.uid, raw.id);
    } else {
      await updateEvent(user.uid, raw.id, {
        ...raw.data,
        exdates: Array.from(new Set([...(raw.data.exdates ?? []), inst.occurrenceDateIso])),
      });
    }
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const handleCreateCalendar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCalName.trim()) return;
    await createCalendar(user.uid, {
      name: newCalName.trim(),
      color: newCalColor,
      visible: true,
      isDefault: calendars.length === 0,
    });
    setNewCalName('');
    setShowCalDialog(false);
    showToast({ message: t('common.saved'), variant: 'success' });
  };

  const detectDayConflicts = (dayInstances: ExpandedCalendarEvent[]) => {
    const timed = dayInstances
      .filter((i) => !i.allDay && i.startIso.length >= 16 && i.endIso.length >= 16)
      .map((i) => ({
        id: i.instanceId,
        startMinute: hhmmToMinutes(i.startIso.slice(11, 16)),
        endMinute: hhmmToMinutes(i.endIso.slice(11, 16)),
      }))
      .filter((x) => x.startMinute >= 0 && x.endMinute > x.startMinute);

    const conflicts = new Set<string>();
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        if (blocksOverlap(timed[i], timed[j])) {
          conflicts.add(timed[i].id);
          conflicts.add(timed[j].id);
        }
      }
    }
    return conflicts;
  };

  const shiftCursor = (dir: -1 | 1) => {
    if (view === 'day') setCursorDate((d) => (dir === 1 ? addDays(d, 1) : subDays(d, 1)));
    else if (view === 'week' || view === 'agenda')
      setCursorDate((d) => (dir === 1 ? addDays(d, 7) : subDays(d, 7)));
    else setCursorDate((d) => (dir === 1 ? addMonths(d, 1) : subMonths(d, 1)));
  };

  const hijriCursor =
    spiritual?.mode === 'muslim'
      ? formatHijriDate(cursorDate, profile.locale, profile.timeZone, profile.numeralSystem)
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.calendar')}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {new Intl.DateTimeFormat(getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn'), {
              month: 'long',
              year: 'numeric',
            }).format(cursorDate)}
            {hijriCursor ? ` · ${hijriCursor}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => setCursorDate(new Date())}>
            {t('calendarPage.todayBtn')}
          </Button>
          <div className="flex items-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
            <button
              type="button"
              onClick={() => shiftCursor(-1)}
              className="p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label={t('common.back')}
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
            </button>
            <button
              type="button"
              onClick={() => shiftCursor(1)}
              className="p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label={t('common.next')}
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" />
            </button>
          </div>
          <Button size="sm" onClick={() => openNewEventDialog()}>
            <Plus className="h-4 w-4" />
            <span>{t('calendarPage.newEvent')}</span>
          </Button>
        </div>
      </div>

      {/* View Switcher & Calendars Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
          {(['day', 'week', 'month', 'agenda', 'year'] as CalendarView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                view === v
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-on-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t(`calendarPage.views.${v}`)}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {calendars.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() =>
                void updateCalendar(user.uid, c.id, { ...c.data, visible: !c.data.visible })
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                c.data.visible
                  ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.data.color }} />
              <span>{c.data.name}</span>
            </button>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setShowCalDialog(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>{t('calendarPage.addCalendar')}</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
        {/* Calendar Main Area */}
        <div className="lg:col-span-3 space-y-4">
          {view === 'year' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {Array.from({ length: 12 }, (_, mIdx) => {
                const monthDate = new Date(cursorDate.getFullYear(), mIdx, 1);
                return (
                  <Card
                    key={mIdx}
                    className="cursor-pointer hover:border-[var(--accent-primary)] p-4"
                    onClick={() => {
                      setCursorDate(monthDate);
                      setView('month');
                    }}
                  >
                    <p className="text-sm font-semibold">
                      {new Intl.DateTimeFormat(getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn'), {
                        month: 'long',
                      }).format(monthDate)}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {new Intl.DateTimeFormat(getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn'), {
                        year: 'numeric',
                      }).format(cursorDate)}
                    </p>
                  </Card>
                );
              })}
            </div>
          ) : view === 'agenda' ? (
            expandedInstances.length === 0 ? (
              <EmptyState
                title={t('calendarPage.emptyTitle')}
                description={t('calendarPage.emptyDesc')}
                action={
                  <Button size="sm" onClick={() => openNewEventDialog()}>
                    {t('calendarPage.newEvent')}
                  </Button>
                }
              />
            ) : (
              <Card className="divide-y divide-[var(--border-hairline)]">
                {expandedInstances.map((inst) => (
                  <div key={inst.instanceId} className="flex items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => openEditEventDialog(inst)}
                      className="text-start cursor-pointer min-w-0 flex-1"
                    >
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {inst.title}
                        {inst.isRecurring && <Repeat className="ms-1.5 inline h-3 w-3 text-[var(--text-muted)]" />}
                      </p>
                      <p className="font-mono-tabular text-xs text-[var(--text-muted)]">
                        {inst.occurrenceDateIso}
                        {!inst.allDay ? ` · ${inst.startIso.slice(11, 16)}–${inst.endIso.slice(11, 16)}` : ` · ${t('calendarPage.allDayLabel')}`}
                        {inst.location ? ` · ${inst.location}` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSkipOccurrence(inst)}
                      className="rounded-lg p-2 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] cursor-pointer"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </Card>
            )
          ) : view === 'month' ? (
            <Card className="p-3">
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-[var(--text-muted)] pb-2">
                {dayList.slice(0, 7).map((d) => (
                  <div key={d.toISOString()}>
                    {new Intl.DateTimeFormat(getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn'), {
                      weekday: 'short',
                    }).format(d)}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {dayList.map((day) => {
                  const iso = format(day, 'yyyy-MM-dd');
                  const dayEvents = expandedInstances.filter((x) => x.occurrenceDateIso === iso);
                  const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
                  return (
                    <div
                      key={iso}
                      onClick={() => openNewEventDialog(iso)}
                      className={`min-h-24 rounded-lg border border-[var(--border-hairline)] p-1.5 cursor-pointer hover:bg-[var(--bg-subtle)] ${
                        !isCurrentMonth ? 'opacity-50' : ''
                      }`}
                    >
                      <div className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                        {new Intl.DateTimeFormat(getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn'), {
                          day: 'numeric',
                        }).format(day)}
                      </div>
                      <div className="mt-1 space-y-1">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <div
                            key={ev.instanceId}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditEventDialog(ev);
                            }}
                            className="truncate rounded px-1.5 py-0.5 text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent-text)]"
                          >
                            {ev.allDay ? '' : `${ev.startIso.slice(11, 16)} `}
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <div className="text-[10px] text-[var(--text-muted)]">+{dayEvents.length - 3}</div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ) : (
            // Week or Day grid
            <div className={`grid gap-3 ${view === 'day' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-7'}`}>
              {dayList.map((day) => {
                const iso = format(day, 'yyyy-MM-dd');
                const dayEvents = expandedInstances.filter((x) => x.occurrenceDateIso === iso);
                const conflicts = detectDayConflicts(dayEvents);
                return (
                  <Card key={iso} className="space-y-2 p-3">
                    <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5">
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {new Intl.DateTimeFormat(getIntlLocale(profile?.locale ?? 'en', profile?.numeralSystem ?? 'latn'), {
                            weekday: 'short',
                            day: 'numeric',
                          }).format(day)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openNewEventDialog(iso)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        aria-label={t('calendarPage.newEvent')}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {dayEvents.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)] py-2">{t('calendarPage.noEventsDay')}</p>
                    ) : (
                      <div className="space-y-1.5">
                        {dayEvents.map((ev) => (
                          <div
                            key={ev.instanceId}
                            onClick={() => openEditEventDialog(ev)}
                            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2 text-xs cursor-pointer hover:border-[var(--accent-primary)]"
                          >
                            <p className="font-semibold text-[var(--text-primary)] truncate">
                              {ev.title}
                            </p>
                            <p className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                              {ev.allDay
                                ? t('calendarPage.allDayLabel')
                                : `${ev.startIso.slice(11, 16)}–${ev.endIso.slice(11, 16)}`}
                            </p>
                            {conflicts.has(ev.instanceId) && (
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--status-warning)]">
                                <AlertTriangle className="h-3 w-3" />
                                <span>{t('calendarPage.conflictWarning')}</span>
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Unscheduled Tasks Side Panel for Time-Blocking */}
        <Card className="space-y-3 h-fit">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('calendarPage.timeBlockPanelTitle')}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('calendarPage.timeBlockPanelDesc')}
          </p>
          {unscheduledTasks.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">{t('calendarPage.noUnscheduledTasks')}</p>
          ) : (
            <ul className="space-y-2">
              {unscheduledTasks.slice(0, 8).map((taskItem) => (
                <li
                  key={taskItem.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] px-2.5 py-2 text-xs"
                >
                  <span className="truncate font-medium">{taskItem.data.title}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openNewEventDialog(taskItem.data.dueDate || rangeStartIso, taskItem.data.title)}
                  >
                    {t('calendarPage.blockBtn')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Create / Edit Event Dialog */}
      <Dialog
        open={showEventDialog}
        onClose={() => setShowEventDialog(false)}
        title={editingEventId ? t('calendarPage.editEvent') : t('calendarPage.newEvent')}
      >
        <form onSubmit={(e) => void handleSaveEvent(e)} className="space-y-4">
          <Input
            label={t('calendarPage.titleLabel')}
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label={t('calendarPage.dateLabel')}
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              required
            />
            <Select
              label={t('calendarPage.calendarLabel')}
              value={evCalendarId}
              onChange={(e) => setEvCalendarId(e.target.value)}
            >
              {calendars.length === 0 && <option value="">{t('extraUi.personalLabel')}</option>}
              {calendars.map((c) => (
                <option key={c.id} value={c.id}>{c.data.name}</option>
              ))}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={evAllDay}
              onChange={(e) => setEvAllDay(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>{t('calendarPage.allDayLabel')}</span>
          </label>
          {!evAllDay && (
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="time"
                label={t('calendarPage.startTimeLabel')}
                value={evStartTime}
                onChange={(e) => setEvStartTime(e.target.value)}
              />
              <Input
                type="time"
                label={t('calendarPage.endTimeLabel')}
                value={evEndTime}
                onChange={(e) => setEvEndTime(e.target.value)}
              />
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <Select
              label={t('calendarPage.repeatLabel')}
              value={evRecurrenceFreq}
              onChange={(e) => setEvRecurrenceFreq(e.target.value as typeof evRecurrenceFreq)}
            >
              <option value="NONE">{t('calendarPage.repeatNone')}</option>
              <option value="DAILY">{t('calendarPage.repeatDaily')}</option>
              <option value="WEEKLY">{t('calendarPage.repeatWeekly')}</option>
              <option value="MONTHLY">{t('calendarPage.repeatMonthly')}</option>
              <option value="YEARLY">{t('calendarPage.repeatYearly')}</option>
            </Select>
            <Input
              type="number"
              min={1}
              max={30}
              label={t('calendarPage.intervalLabel')}
              value={String(evRecurrenceInterval)}
              onChange={(e) => setEvRecurrenceInterval(Number(e.target.value) || 1)}
            />
            <Input
              type="date"
              label={t('calendarPage.untilLabel')}
              value={evRecurrenceUntil}
              onChange={(e) => setEvRecurrenceUntil(e.target.value)}
            />
          </div>
          <Input
            label={t('calendarPage.locationLabel')}
            value={evLocation}
            onChange={(e) => setEvLocation(e.target.value)}
          />
          <Textarea
            label={t('tasksPage.notesLabel')}
            rows={2}
            value={evDesc}
            onChange={(e) => setEvDesc(e.target.value)}
          />
          <div className="flex justify-between gap-2">
            {editingEventId ? (
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  void deleteEvent(user.uid, editingEventId);
                  setShowEventDialog(false);
                }}
              >
                {t('common.delete')}
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setShowEventDialog(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit">{t('common.save')}</Button>
            </div>
          </div>
        </form>
      </Dialog>

      {/* New Calendar Dialog */}
      <Dialog
        open={showCalDialog}
        onClose={() => setShowCalDialog(false)}
        title={t('calendarPage.addCalendar')}
      >
        <form onSubmit={(e) => void handleCreateCalendar(e)} className="space-y-4">
          <Input
            label={t('calendarPage.calendarNameLabel')}
            value={newCalName}
            onChange={(e) => setNewCalName(e.target.value)}
            required
          />
          <div className="flex gap-2">
            {CALENDAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setNewCalColor(c)}
                className={`h-8 w-8 rounded-full border-2 cursor-pointer ${
                  newCalColor === c ? 'border-[var(--text-primary)]' : 'border-transparent'
                }`}
                style={{ backgroundColor: c }}
                aria-label={c}
              />
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowCalDialog(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
