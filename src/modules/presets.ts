import {
  CORE_MODULE_IDS,
  MODULE_IDS,
  WIDGET_IDS,
  type FocusAreaId,
  type ModuleId,
  type RoleId,
  type WidgetId,
} from '../../shared/constants.ts';
import { MODULE_REGISTRY } from './registry.ts';

export interface RoleMetadata {
  id: RoleId;
  labelKey: string;
  descriptionKey: string;
  category: 'education' | 'career' | 'life';
  isChildRole?: boolean;
}

export const ROLE_CATALOG: RoleMetadata[] = [
  { id: 'nursery_preschool', labelKey: 'roles.nursery_preschool.label', descriptionKey: 'roles.nursery_preschool.desc', category: 'education', isChildRole: true },
  { id: 'primary_student', labelKey: 'roles.primary_student.label', descriptionKey: 'roles.primary_student.desc', category: 'education', isChildRole: true },
  { id: 'middle_student', labelKey: 'roles.middle_student.label', descriptionKey: 'roles.middle_student.desc', category: 'education' },
  { id: 'high_school_student', labelKey: 'roles.high_school_student.label', descriptionKey: 'roles.high_school_student.desc', category: 'education' },
  { id: 'college_student', labelKey: 'roles.college_student.label', descriptionKey: 'roles.college_student.desc', category: 'education' },
  { id: 'university_student', labelKey: 'roles.university_student.label', descriptionKey: 'roles.university_student.desc', category: 'education' },
  { id: 'researcher', labelKey: 'roles.researcher.label', descriptionKey: 'roles.researcher.desc', category: 'education' },
  { id: 'teacher', labelKey: 'roles.teacher.label', descriptionKey: 'roles.teacher.desc', category: 'career' },
  { id: 'job_holder', labelKey: 'roles.job_holder.label', descriptionKey: 'roles.job_holder.desc', category: 'career' },
  { id: 'freelancer', labelKey: 'roles.freelancer.label', descriptionKey: 'roles.freelancer.desc', category: 'career' },
  { id: 'business_owner', labelKey: 'roles.business_owner.label', descriptionKey: 'roles.business_owner.desc', category: 'career' },
  { id: 'wage_worker', labelKey: 'roles.wage_worker.label', descriptionKey: 'roles.wage_worker.desc', category: 'career' },
  { id: 'homemaker', labelKey: 'roles.homemaker.label', descriptionKey: 'roles.homemaker.desc', category: 'life' },
  { id: 'parent', labelKey: 'roles.parent.label', descriptionKey: 'roles.parent.desc', category: 'life' },
  { id: 'retired', labelKey: 'roles.retired.label', descriptionKey: 'roles.retired.desc', category: 'life' },
  { id: 'general', labelKey: 'roles.general.label', descriptionKey: 'roles.general.desc', category: 'life' },
];

export function getRecommendedModulesForRoles(
  roles: RoleId[],
  focusAreas: FocusAreaId[] = [],
  includeSpiritual = false
): ModuleId[] {
  const recommended = new Set<ModuleId>(CORE_MODULE_IDS);

  for (const mod of MODULE_REGISTRY) {
    if (mod.recommendedForRoles.some((r) => roles.includes(r))) {
      recommended.add(mod.id);
    }
  }

  if (focusAreas.includes('study') || focusAreas.includes('learning')) {
    recommended.add('study_core');
  }
  if (focusAreas.includes('work')) {
    recommended.add('work');
  }
  if (focusAreas.includes('home')) {
    recommended.add('home');
  }
  if (focusAreas.includes('finances')) {
    recommended.add('finance');
  }
  if (focusAreas.includes('family')) {
    recommended.add('family');
  }
  if (includeSpiritual || focusAreas.includes('faith')) {
    recommended.add('spiritual');
  }

  return MODULE_IDS.filter((id) => recommended.has(id));
}

export function getDefaultWidgetOrderForModules(enabledModules: ModuleId[]): WidgetId[] {
  const enabledSet = new Set<ModuleId>(enabledModules);
  const preferredOrder: WidgetId[] = [
    'today_glance',
    'wage_quick_panel',
    'priority_tasks',
    'today_schedule',
    'study_focus',
    'work_focus',
    'home_snapshot',
    'prayer_times',
    'finance_snapshot',
    'family_snapshot',
    'habit_checkins',
    'goal_progress',
    'upcoming_deadlines',
    'weekly_progress',
    'ai_plan_day',
  ];

  // Keep all known widgets in order so newly enabled modules appear predictably
  const ordered = preferredOrder.filter((w) => WIDGET_IDS.includes(w));
  if (enabledSet.has('wage')) {
    return ordered;
  }
  return ordered;
}
