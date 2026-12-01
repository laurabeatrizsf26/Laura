import { AttentionLevel, PastelTheme, Topic } from '../types';

export interface ThemePalette {
  surface: string;
  accent: string;
  softBorder: string;
  label: string;
  textOnSurface: string;
}

export const THEME_PALETTES: Record<PastelTheme, ThemePalette> = {
  pink: {
    surface: '#FCE7F3',
    accent: '#EC4899',
    softBorder: '#FBCFE8',
    label: 'Rosa',
    textOnSurface: '#831843',
  },
  lavender: {
    surface: '#F3E8FF',
    accent: '#9333EA',
    softBorder: '#E9D5FF',
    label: 'Lavanda',
    textOnSurface: '#581C87',
  },
  peach: {
    surface: '#FFEDD5',
    accent: '#F97316',
    softBorder: '#FED7AA',
    label: 'Pêssego',
    textOnSurface: '#7C2D12',
  },
  mint: {
    surface: '#DCFCE7',
    accent: '#10B981',
    softBorder: '#BBF7D0',
    label: 'Menta',
    textOnSurface: '#065F46',
  },
  butter: {
    surface: '#FEF9C3',
    accent: '#EAB308',
    softBorder: '#FEF08A',
    label: 'Manteiga',
    textOnSurface: '#713F12',
  },
};

export const PASTEL_ORDER: PastelTheme[] = ['pink', 'lavender', 'peach', 'mint', 'butter'];

export function getThemePalette(theme: PastelTheme): ThemePalette {
  return THEME_PALETTES[theme] ?? THEME_PALETTES.pink;
}

export function getTopicAccuracy(topic: Topic): number | null {
  if (topic.questionsTotal <= 0) return null;
  return Math.round((topic.questionsCorrect / topic.questionsTotal) * 100);
}

export function getTopicAttention(topic: Topic): {
  level: AttentionLevel;
  accuracy: number | null;
  label: string;
  recommendation: string;
  surface: string;
  accent: string;
  textColor: string;
} {
  const accuracy = getTopicAccuracy(topic);
  if (accuracy === null) {
    return {
      level: 'sem_dados',
      accuracy: null,
      label: 'Sem bateria registrada',
      recommendation: 'Resolva questões para calibrar o termômetro',
      surface: '#F9F6F8',
      accent: '#7D707B',
      textColor: '#7D707B',
    };
  }
  if (accuracy < 60) {
    return {
      level: 'critico',
      accuracy,
      label: 'Crítico',
      recommendation: 'Reestudo prioritário de Lei Seca e base',
      surface: '#FCE7F3',
      accent: '#EC4899',
      textColor: '#9D174D',
    };
  }
  if (accuracy < 80) {
    return {
      level: 'atencao',
      accuracy,
      label: 'Atenção',
      recommendation: 'Reforçar bateria de questões direcionadas',
      surface: '#FFEDD5',
      accent: '#F97316',
      textColor: '#9A3412',
    };
  }
  return {
    level: 'dominio',
    accuracy,
    label: 'Domínio',
    recommendation: 'Manutenção periódica via revisões SRS',
    surface: '#DCFCE7',
    accent: '#10B981',
    textColor: '#065F46',
  };
}

export function formatMinutesToHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export function formatSecondsToHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(safe / 3600);
  const remAfterH = safe % 3600;
  const m = Math.floor(remAfterH / 60);
  const s = remAfterH % 60;

  if (h === 0 && m === 0 && s === 0) return '0h';
  if (h === 0) {
    if (s === 0) return `${m}min`;
    if (m === 0) return `${s}s`;
    return `${m}min ${s}s`;
  }
  const parts = [`${h}h`];
  if (m > 0 || s > 0) {
    parts.push(`${m}min`);
  }
  if (s > 0) {
    parts.push(`${s}s`);
  }
  return parts.join(' ');
}

export function formatDatePTBR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

export function formatShortDatePTBR(isoDate: string): string {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const months = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  return `${d} ${months[m - 1] ?? ''}`;
}
