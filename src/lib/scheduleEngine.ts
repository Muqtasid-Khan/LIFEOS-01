export interface TimeBlock {
  title: string;
  startMinute: number; // 0..1439
  endMinute: number;   // 1..1440
  source: 'calendar' | 'timetable' | 'prayer' | 'proposed';
}

export function hhmmToMinutes(hhmm: string): number {
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return -1;
  const h = Number.parseInt(m[1], 10);
  const min = Number.parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

export function minutesToHhmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function blocksOverlap(a: Pick<TimeBlock, 'startMinute' | 'endMinute'>, b: Pick<TimeBlock, 'startMinute' | 'endMinute'>): boolean {
  return a.startMinute < b.endMinute && b.startMinute < a.endMinute;
}

/**
 * Validates and de-conflicts proposed day blocks against fixed commitments
 * (calendar events, timetable slots, prayer buffers). If a proposed slot collides,
 * shifts it forward to the next non-overlapping free window before 22:30, or omits it.
 */
export function fitNonOverlappingDayBlocks(
  fixedBlocks: TimeBlock[],
  proposedBlocks: Array<{ title: string; startHhmm: string; durationMinutes: number; taskId?: string | null }>
): Array<{ title: string; startHhmm: string; endHhmm: string; taskId: string | null; shiftedFromOverlap: boolean }> {
  const occupied: Array<{ startMinute: number; endMinute: number }> = fixedBlocks
    .filter((b) => b.endMinute > b.startMinute)
    .map((b) => ({ startMinute: b.startMinute, endMinute: b.endMinute }))
    .sort((a, b) => a.startMinute - b.startMinute);

  const accepted: Array<{
    title: string;
    startHhmm: string;
    endHhmm: string;
    taskId: string | null;
    shiftedFromOverlap: boolean;
  }> = [];

  for (const prop of proposedBlocks) {
    const dur = Math.max(15, Math.min(240, prop.durationMinutes || 30));
    const preferredStart = Math.max(360, hhmmToMinutes(prop.startHhmm)); // >= 06:00
    let candidateStart = preferredStart >= 0 ? preferredStart : 540; // fallback 09:00
    let shifted = false;

    let guard = 0;
    while (guard < 48) {
      guard += 1;
      const candidateEnd = candidateStart + dur;
      if (candidateEnd > 22 * 60 + 30) {
        candidateStart = -1;
        break;
      }
      const conflict = occupied.find((occ) =>
        blocksOverlap({ startMinute: candidateStart, endMinute: candidateEnd }, occ)
      );
      if (!conflict) break;
      candidateStart = conflict.endMinute + 5;
      shifted = true;
    }

    if (candidateStart === -1) continue;
    const finalEnd = candidateStart + dur;
    occupied.push({ startMinute: candidateStart, endMinute: finalEnd });
    occupied.sort((a, b) => a.startMinute - b.startMinute);

    accepted.push({
      title: prop.title,
      startHhmm: minutesToHhmm(candidateStart),
      endHhmm: minutesToHhmm(finalEnd),
      taskId: prop.taskId ?? null,
      shiftedFromOverlap: shifted,
    });
  }

  return accepted;
}
