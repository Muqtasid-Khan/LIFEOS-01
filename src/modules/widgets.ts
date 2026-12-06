import type { ModuleId, WidgetId } from '../../shared/constants.ts';

export interface WidgetDefinition {
  id: WidgetId;
  titleKey: string;
  descriptionKey: string;
  requiredModule: ModuleId;
  colSpan: 1 | 2;
}

export const WIDGET_REGISTRY: WidgetDefinition[] = [
  {
    id: 'today_glance',
    titleKey: 'widgets.today_glance.title',
    descriptionKey: 'widgets.today_glance.description',
    requiredModule: 'today',
    colSpan: 2,
  },
  {
    id: 'wage_quick_panel',
    titleKey: 'widgets.wage_quick_panel.title',
    descriptionKey: 'widgets.wage_quick_panel.description',
    requiredModule: 'wage',
    colSpan: 2,
  },
  {
    id: 'priority_tasks',
    titleKey: 'widgets.priority_tasks.title',
    descriptionKey: 'widgets.priority_tasks.description',
    requiredModule: 'tasks',
    colSpan: 1,
  },
  {
    id: 'today_schedule',
    titleKey: 'widgets.today_schedule.title',
    descriptionKey: 'widgets.today_schedule.description',
    requiredModule: 'schedule',
    colSpan: 1,
  },
  {
    id: 'upcoming_deadlines',
    titleKey: 'widgets.upcoming_deadlines.title',
    descriptionKey: 'widgets.upcoming_deadlines.description',
    requiredModule: 'tasks',
    colSpan: 1,
  },
  {
    id: 'habit_checkins',
    titleKey: 'widgets.habit_checkins.title',
    descriptionKey: 'widgets.habit_checkins.description',
    requiredModule: 'habits',
    colSpan: 1,
  },
  {
    id: 'goal_progress',
    titleKey: 'widgets.goal_progress.title',
    descriptionKey: 'widgets.goal_progress.description',
    requiredModule: 'goals',
    colSpan: 1,
  },
  {
    id: 'study_focus',
    titleKey: 'widgets.study_focus.title',
    descriptionKey: 'widgets.study_focus.description',
    requiredModule: 'study_core',
    colSpan: 1,
  },
  {
    id: 'work_focus',
    titleKey: 'widgets.work_focus.title',
    descriptionKey: 'widgets.work_focus.description',
    requiredModule: 'work',
    colSpan: 1,
  },
  {
    id: 'home_snapshot',
    titleKey: 'widgets.home_snapshot.title',
    descriptionKey: 'widgets.home_snapshot.description',
    requiredModule: 'home',
    colSpan: 1,
  },
  {
    id: 'prayer_times',
    titleKey: 'widgets.prayer_times.title',
    descriptionKey: 'widgets.prayer_times.description',
    requiredModule: 'spiritual',
    colSpan: 1,
  },
  {
    id: 'finance_snapshot',
    titleKey: 'widgets.finance_snapshot.title',
    descriptionKey: 'widgets.finance_snapshot.description',
    requiredModule: 'finance',
    colSpan: 1,
  },
  {
    id: 'family_snapshot',
    titleKey: 'widgets.family_snapshot.title',
    descriptionKey: 'widgets.family_snapshot.description',
    requiredModule: 'family',
    colSpan: 1,
  },
  {
    id: 'weekly_progress',
    titleKey: 'widgets.weekly_progress.title',
    descriptionKey: 'widgets.weekly_progress.description',
    requiredModule: 'reports',
    colSpan: 1,
  },
  {
    id: 'ai_plan_day',
    titleKey: 'widgets.ai_plan_day.title',
    descriptionKey: 'widgets.ai_plan_day.description',
    requiredModule: 'today',
    colSpan: 1,
  },
];

export function getWidgetDefinition(id: WidgetId): WidgetDefinition | undefined {
  return WIDGET_REGISTRY.find((w) => w.id === id);
}
