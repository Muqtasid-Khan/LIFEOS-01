import { useEffect, useState } from 'react';
import { Briefcase, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WORK_PROJECT_STATUSES, type WorkProjectStatus } from '../../../shared/constants.ts';
import type { MeetingInput, SkillItemInput, WorkProjectInput } from '../../../shared/schemas.ts';
import { useAuth } from '../../app/AuthContext.tsx';
import { Button } from '../../components/ui/Button.tsx';
import { Card } from '../../components/ui/Card.tsx';
import { Input, Select } from '../../components/ui/FormControls.tsx';
import { PageSkeleton } from '../../components/ui/Skeleton.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import type { WithId } from '../../lib/db.ts';
import {
  createMeeting,
  createSkill,
  createWorkProject,
  deleteMeeting,
  deleteSkill,
  deleteWorkProject,
  subscribeMeetings,
  subscribeSkills,
  subscribeWorkProjects,
  updateSkill,
  updateWorkProject,
} from '../../lib/dbCollections.ts';

export function WorkPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [projects, setProjects] = useState<Array<WithId<WorkProjectInput>>>([]);
  const [meetings, setMeetings] = useState<Array<WithId<MeetingInput>>>([]);
  const [skills, setSkills] = useState<Array<WithId<SkillItemInput>>>([]);
  const [ready, setReady] = useState(false);

  const [projTitle, setProjTitle] = useState('');
  const [projClient, setProjClient] = useState('');
  const [projDeadline, setProjDeadline] = useState('');

  const [meetTitle, setMeetTitle] = useState('');
  const [meetDate, setMeetDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [meetTime, setMeetTime] = useState('10:00');
  const [meetAgenda, setMeetAgenda] = useState('');

  const [skillName, setSkillName] = useState('');
  const [skillTarget, setSkillTarget] = useState('Proficient');

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeWorkProjects(user.uid, (rows) => {
        setProjects(rows);
        setReady(true);
      }),
      subscribeMeetings(user.uid, setMeetings),
      subscribeSkills(user.uid, setSkills),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  if (!user || !ready) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <div className="space-y-1 border-b border-[var(--border-hairline)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">{t('nav.work')}</h1>
        <p className="text-sm text-[var(--text-secondary)]">{t('workPage.subtitle')}</p>
      </div>

      {/* Projects */}
      <Card className="space-y-4">
        <h2 className="font-display text-lg font-semibold flex items-center gap-2">
          <Briefcase className="h-4 w-4 text-[var(--accent-text)]" />
          <span>{t('workPage.projectsTitle')}</span>
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!projTitle.trim()) return;
            void createWorkProject(user.uid, {
              title: projTitle.trim(),
              clientOrTeam: projClient.trim(),
              status: 'active',
              deadline: projDeadline || null,
              progress: 0,
              notes: '',
            });
            setProjTitle('');
            setProjClient('');
            showToast({ message: t('common.saved'), variant: 'success' });
          }}
          className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end"
        >
          <Input label={t('tasksPage.titleLabel')} value={projTitle} onChange={(e) => setProjTitle(e.target.value)} required />
          <Input label={t('workPage.clientTeamLabel')} value={projClient} onChange={(e) => setProjClient(e.target.value)} />
          <Input type="date" label={t('tasksPage.dueDateLabel')} value={projDeadline} onChange={(e) => setProjDeadline(e.target.value)} />
          <Button type="submit"><Plus className="h-4 w-4" />{t('common.add')}</Button>
        </form>

        <div className="divide-y divide-[var(--border-hairline)]">
          {projects.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="space-y-1.5 flex-1 min-w-48">
                <div className="flex items-center justify-between gap-2 max-w-xs">
                  <p className="text-sm font-semibold">{p.data.title}</p>
                  <span className="font-mono-tabular text-xs font-medium text-[var(--accent-text)]">{p.data.progress}%</span>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  {p.data.clientOrTeam || t('extraUi.internalLabel')} {p.data.deadline ? `· ${p.data.deadline}` : ''}
                </p>
                <div className="h-1.5 w-48 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div className="progress-fill h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${p.data.progress}%` }} />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={p.data.progress}
                  onChange={(e) =>
                    void updateWorkProject(user.uid, p.id, { ...p.data, progress: Number(e.target.value) })
                  }
                  className="w-48 accent-[var(--accent-primary)]"
                />
              </div>
              <div className="flex items-center gap-2">
                <Select
                  value={p.data.status}
                  onChange={(e) =>
                    void updateWorkProject(user.uid, p.id, { ...p.data, status: e.target.value as WorkProjectStatus })
                  }
                >
                  {WORK_PROJECT_STATUSES.map((s) => (
                    <option key={s} value={s}>{t(`extraUi.workStatuses.${s}`)}</option>
                  ))}
                </Select>
                <button type="button" onClick={() => void deleteWorkProject(user.uid, p.id)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Meetings & Skills */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="font-display text-base font-semibold">{t('workPage.meetingsTitle')}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!meetTitle.trim()) return;
              void createMeeting(user.uid, {
                projectId: null,
                title: meetTitle.trim(),
                dateIso: meetDate,
                timeStr: meetTime,
                attendees: [],
                agenda: meetAgenda.trim(),
                notes: '',
              });
              setMeetTitle('');
              setMeetAgenda('');
              showToast({ message: t('common.saved'), variant: 'success' });
            }}
            className="space-y-3"
          >
            <Input label={t('tasksPage.titleLabel')} value={meetTitle} onChange={(e) => setMeetTitle(e.target.value)} required />
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" label={t('calendarPage.dateLabel')} value={meetDate} onChange={(e) => setMeetDate(e.target.value)} />
              <Input type="time" label={t('calendarPage.startTimeLabel')} value={meetTime} onChange={(e) => setMeetTime(e.target.value)} />
            </div>
            <Input label={t('workPage.agendaLabel')} value={meetAgenda} onChange={(e) => setMeetAgenda(e.target.value)} />
            <Button type="submit" size="sm">{t('common.add')}</Button>
          </form>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {meetings.map((m) => (
              <li key={m.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium">{m.data.title}</p>
                  <p className="text-xs text-[var(--text-muted)]">{m.data.dateIso} {m.data.timeStr} {m.data.agenda ? `· ${m.data.agenda}` : ''}</p>
                </div>
                <button type="button" onClick={() => void deleteMeeting(user.uid, m.id)} className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-display text-base font-semibold">{t('workPage.skillsTitle')}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!skillName.trim()) return;
              void createSkill(user.uid, {
                name: skillName.trim(),
                currentLevel: 'Learning',
                targetLevel: skillTarget.trim() || 'Proficient',
                hoursLogged: 0,
                nextStep: '',
              });
              setSkillName('');
              showToast({ message: t('common.saved'), variant: 'success' });
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-3 items-end"
          >
            <Input label={t('workPage.skillNameLabel')} value={skillName} onChange={(e) => setSkillName(e.target.value)} required />
            <Input label={t('workPage.targetLevelLabel')} value={skillTarget} onChange={(e) => setSkillTarget(e.target.value)} />
            <Button type="submit" size="sm">{t('common.add')}</Button>
          </form>
          <ul className="divide-y divide-[var(--border-hairline)]">
            {skills.map((sk) => (
              <li key={sk.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium">{sk.data.name}</p>
                  <p className="text-xs text-[var(--text-muted)]">{sk.data.currentLevel} → {sk.data.targetLevel} · {sk.data.hoursLogged}h</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void updateSkill(user.uid, sk.id, { ...sk.data, hoursLogged: sk.data.hoursLogged + 1 })
                    }
                  >
                    +1h
                  </Button>
                  <button type="button" onClick={() => void deleteSkill(user.uid, sk.id)} className="p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
