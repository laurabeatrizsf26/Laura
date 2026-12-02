export type PomodoroMode = `${number}/${number}`;

export function isPomodoroMode(value: unknown): value is PomodoroMode {
  return typeof value === 'string' && /^[1-9]\d{0,3}\/[1-9]\d{0,3}$/.test(value);
}

export function pomodoroMinutes(mode: PomodoroMode, phase: 'focus' | 'break'): number {
  return Number(mode.split('/')[phase === 'focus' ? 0 : 1]);
}
