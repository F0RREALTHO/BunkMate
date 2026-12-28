import type { SubjectResponse } from '../types';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function formatPercentage(value: number | null): string {
  if (value === null || value === undefined) return '—';
  return `${value.toFixed(1)}%`;
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}


// Preview only. The saved response replaces all derived fields together.
export function previewAttendance(s: SubjectResponse, mark: 'PRESENT' | 'ABSENT', step: 1 | -1): SubjectResponse {
  const total = s.totalClasses + step;
  const attended = s.attendedClasses + (mark === 'PRESENT' ? step : 0);
  if (attended < 0 || attended > total) return s;
  const target = s.requiredPercentage;
  const deficit = target * total - 100 * attended;
  const skip = target > 0 ? Math.max(0, Math.floor(-deficit / target)) : 0;
  const needed = target < 100 ? Math.max(0, Math.ceil(deficit / (100 - target))) : 0;
  return {
    ...s, totalClasses: total, attendedClasses: attended,
    attendancePercentage: total ? Math.round(attended * 1000 / total) / 10 : null,
    classesCanSkip: skip, classesNeeded: needed,
    status: deficit > 0 ? 'DANGER' : skip ? 'SAFE' : 'WARNING',
    statusMessage: 'Saving attendance…',
  };
}
