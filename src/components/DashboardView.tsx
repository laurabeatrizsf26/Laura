import React, { useState, useMemo } from 'react';
import {
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Bookmark,
  Sparkles,
  BookOpen,
  Pencil,
  X,
  Palette,
  Image as ImageIcon,
} from 'lucide-react';
import {
  CalendarEvent,
  CalendarEventType,
  DesignSettings,
  PlanningConfig,
  PomodoroSession,
  ScheduleHealthReport,
  WorkspaceState,
} from '../types';
import { getTodayISO } from '../data/seedData';
import {
  formatDatePTBR,
  formatMinutesToHours,
  formatSecondsToHMS,
  getThemePalette,
  getTopicAttention,
} from '../utils/theme';
import { getUnifiedStudySessions, getWorkspaceTotalStudySeconds } from '../utils/studyStats';
import {
  computeWorkspaceQuestionStats,
  formatIntPTBR,
  formatPct2,
} from '../utils/questionStats';
import { DEFAULT_DESIGN_SETTINGS } from '../utils/designPresets';
import { PomodoroMode } from './PomodoroTimerModal';
import { StudioSection } from './DesignStudioModal';

interface DashboardViewProps {
  workspace: WorkspaceState;
  scheduleHealth: ScheduleHealthReport;
  onStartStudy: (subjectId: string, topicId?: string, mode?: PomodoroMode, eventId?: string) => void;
  onToggleCalendarEvent: (eventId: string) => void;
  onUpdateCalendarEvent: (eventId: string, patch: Partial<CalendarEvent>) => void;
  onDeleteCalendarEvent: (eventId: string) => void;
  onRecalculateSchedule: () => void;
  onOpenDisciplines: () => void;
  onOpenSRS: () => void;
  onUpdatePlanningConfig: (patch: Partial<PlanningConfig>) => void;
  onUpdateKpiTotals: (params: {
    targetMinutes?: number;
    targetQuestionsTotal?: number;
    targetQuestionsCorrect?: number;
    todayQuestionsDone?: number;
    resetAdjustments?: boolean;
  }) => void;
  designSettings: DesignSettings;
  pomodoroSessions: PomodoroSession[];
  onOpenDesignStudio: (section?: StudioSection) => void;
  isAdmin?: boolean;
}

type ActiveEditor =
  | null
  | { type: 'countdown' }
  | { type: 'hours' }
  | { type: 'questions' }
  | { type: 'questionGoal' }
  | { type: 'event'; eventId: string };

export const DashboardView: React.FC<DashboardViewProps> = ({
  workspace,
  scheduleHealth,
  onStartStudy,
  onToggleCalendarEvent,
  onUpdateCalendarEvent,
  onDeleteCalendarEvent,
  onRecalculateSchedule,
  onOpenDisciplines,
  onOpenSRS,
  onUpdatePlanningConfig,
  onUpdateKpiTotals,
  designSettings,
  pomodoroSessions,
  onOpenDesignStudio,
  isAdmin = true,
}) => {
  const today = getTodayISO();

  // Active KPI / Countdown / Event edit modal state
  const [activeEditor, setActiveEditor] = useState<ActiveEditor>(null);

  // Form states for editors
  const [editExamTitle, setEditExamTitle] = useState('');
  const [editStartDate, setEditStartDate] = useState('');
  const [editExamDate, setEditExamDate] = useState('');
  const [showDailyAverage, setShowDailyAverage] = useState(() => {
    try { return localStorage.getItem('laurea_hide_daily_average') !== 'true'; }
    catch { return true; }
  });
  const toggleDailyAverage = () => {
    const next = !showDailyAverage;
    setShowDailyAverage(next);
    try { localStorage.setItem('laurea_hide_daily_average', String(!next)); }
    catch { /* The toggle still works for this visit. */ }
  };
  const [editDailyGoal, setEditDailyGoal] = useState(40);

  const [editHoursVal, setEditHoursVal] = useState(0);
  const [editMinsVal, setEditMinsVal] = useState(0);

  const [editQTotal, setEditQTotal] = useState(0);
  const [editQCorrect, setEditQCorrect] = useState(0);
  const [editQToday, setEditQToday] = useState(0);



  const [editEvTitle, setEditEvTitle] = useState('');
  const [editEvDate, setEditEvDate] = useState('');
  const [editEvType, setEditEvType] = useState<CalendarEventType>('estudo');
  const [editEvDuration, setEditEvDuration] = useState(50);

  // Global KPIs (historical imported + topics + optional manual offsets)
  const totalStudySeconds = getWorkspaceTotalStudySeconds(workspace, pomodoroSessions);
  const totalMinutes = Math.round(totalStudySeconds / 60);
  const studySessions = getUnifiedStudySessions(workspace, pomodoroSessions);
  const totalStudySessionsCount = studySessions.length;
  const pomodoroSeconds = studySessions.reduce((total, session) =>
    total + (session.pomodoroSessionId ? session.durationSeconds : 0), 0);
  const manualAdjustmentSeconds = (workspace.kpiAdjustments?.minutesOffset ?? 0) * 60;
  const uniqueStudyDaysCount = useMemo(() => {
    const dates = new Set<string>();
    studySessions.forEach((s) => {
      if (s.date) dates.add(s.date);
    });
    workspace.calendarEvents.forEach((ev) => {
      if (ev.completed && ev.type !== 'prova' && ev.date) {
        dates.add(ev.date);
      }
    });
    return Math.max(1, dates.size);
  }, [studySessions, workspace.calendarEvents]);

  const averageDailyStudySeconds = totalStudySeconds / uniqueStudyDaysCount;
  const questionStats = computeWorkspaceQuestionStats(workspace);
  const totalQuestions = questionStats.accumulated.total;
  const totalCorrect = questionStats.accumulated.correct;
  const totalErrors = questionStats.accumulated.errors;
  const globalAccuracyFormatted = formatPct2(questionStats.accumulated.accuracyPct, '0,00%');

  // Today's queue
  const todayEvents = workspace.calendarEvents.filter((ev) => ev.date === today && ev.type !== 'prova');
  const srsDueToday = workspace.subjects.flatMap((sub) =>
    sub.topics
      .filter((t) => t.srs.nextReviewDate && t.srs.nextReviewDate <= today)
      .map((topic) => ({ subject: sub, topic }))
  );

  // Countdown progress
  const totalDaysPlan = Math.max(
    1,
    Math.round(
      (new Date(workspace.planningConfig.examDate).getTime() -
        new Date(workspace.planningConfig.startDate).getTime()) /
        86400000
    )
  );
  const elapsedPct = Math.min(
    100,
    Math.max(5, Math.round(((totalDaysPlan - scheduleHealth.daysUntilExam) / totalDaysPlan) * 100))
  );

  const healthStyles =
    scheduleHealth.status === 'no_prazo'
      ? { bg: '#DCFCE7', accent: '#10B981', text: '#065F46' }
      : scheduleHealth.status === 'atencao'
      ? { bg: '#FFEDD5', accent: '#F97316', text: '#9A3412' }
      : { bg: '#FCE7F3', accent: '#EC4899', text: '#9D174D' };

  const openCountdownEditor = () => {
    setEditExamTitle(workspace.planningConfig.examTitle);
    setEditStartDate(workspace.planningConfig.startDate);
    setEditExamDate(workspace.planningConfig.examDate);
    setEditDailyGoal(workspace.planningConfig.dailyQuestionGoal);
    setActiveEditor({ type: 'countdown' });
  };

  const openHoursEditor = () => {
    setEditHoursVal(Math.floor(totalMinutes / 60));
    setEditMinsVal(totalMinutes % 60);
    setActiveEditor({ type: 'hours' });
  };

  const openQuestionsEditor = () => {
    setEditQTotal(totalQuestions);
    setEditQCorrect(totalCorrect);
    setEditQToday(workspace.todayQuestionsDone);
    setActiveEditor({ type: 'questions' });
  };



  const openEventEditor = (ev: CalendarEvent) => {
    setEditEvTitle(ev.title);
    setEditEvDate(ev.date);
    setEditEvType(ev.type);
    setEditEvDuration(ev.durationMinutes);
    setActiveEditor({ type: 'event', eventId: ev.id });
  };

  return (
    <div className="space-y-8">
      {/* Compact Editorial Hero */}
      <section className="laurea-card p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#9333EA] mb-2">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{designSettings.heroTagline || DEFAULT_DESIGN_SETTINGS.heroTagline}</span>
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={openCountdownEditor}
                className="inline-flex items-center gap-1 text-[#7D707B] font-medium hover:text-[#3B323A] cursor-pointer"
                title="Editar nome do projeto e datas"
              >
                <span>{workspace.planningConfig.examTitle}</span>
                <Pencil className="h-3 w-3" />
              </button>
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#3B323A] leading-tight text-balance">
              {designSettings.heroTitlePrefix || DEFAULT_DESIGN_SETTINGS.heroTitlePrefix}{' '}
              <span className="editorial-highlight italic">
                {designSettings.heroTitleHighlight || DEFAULT_DESIGN_SETTINGS.heroTitleHighlight}
              </span>
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenDesignStudio('cores')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FBCFE8] bg-[#FCE7F3]/45 px-3.5 py-1.5 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3] transition cursor-pointer"
              >
                <Palette className="h-3.5 w-3.5" />
                Personalizar Design
              </button>
              <button
                type="button"
                onClick={() => onOpenDesignStudio('papel')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E9D5FF] bg-[#F3E8FF]/55 px-3.5 py-1.5 text-xs font-semibold text-[#6B21A8] hover:bg-[#F3E8FF] transition cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                Papel de Fundo
              </button>
            </div>
          </div>

          {/* Exam Countdown (Editable) */}
          <div className="w-full lg:w-[360px] rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-[#3B323A] gap-2">
              <span>Contagem para a Prova</span>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-[#EC4899]">
                  Faltam {scheduleHealth.daysUntilExam} dias
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={openCountdownEditor}
                    aria-label="Editar contagem para a prova"
                    title="Editar data da prova e meta diária"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#F3EAEF] bg-white px-2 py-0.5 text-[11px] font-medium text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" /> Editar
                  </button>
                )}
              </div>
            </div>
            <div className="mt-2 h-2 rounded-full bg-[#F3EAEF] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${elapsedPct}%`,
                  background:
                    'linear-gradient(to right, var(--accent-primary), var(--accent-secondary))',
                }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-[#7D707B] tabular-nums">
              Prova em {formatDatePTBR(workspace.planningConfig.examDate)} · Meta:{' '}
              {workspace.todayQuestionsDone}/{workspace.planningConfig.dailyQuestionGoal} questões hoje
            </p>
          </div>
        </div>

        {/* 4-column KPI strip (ALL Editable) */}
        <div className="mt-6 pt-6 border-t border-[#F3EAEF] grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[#FCE7F3]/45 px-4 py-3.5 relative group">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#7D707B]">Horas Líquidas</p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openHoursEditor}
                  aria-label="Editar horas líquidas"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#9D174D] hover:bg-white/70 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" /> Editar
                </button>
              )}
            </div>
            <p className="tabular-nums font-editorial text-2xl font-semibold text-[#3B323A] mt-0.5">
              {formatSecondsToHMS(totalStudySeconds)}
            </p>
            {totalStudySessionsCount > 0 && (
              <p className="tabular-nums text-[11px] text-[#7D707B] mt-0.5">
                {totalStudySessionsCount} sessões · {uniqueStudyDaysCount} dias estudados
              </p>
            )}
            <p className="tabular-nums text-[11px] text-[#7D707B] mt-0.5">
              Inclui {formatSecondsToHMS(pomodoroSeconds)} de Pomodoro
            </p>
            {manualAdjustmentSeconds !== 0 && (
              <p className="tabular-nums text-[11px] text-[#7D707B] mt-0.5">
                Ajuste manual {manualAdjustmentSeconds < 0 ? '−' : '+'}{formatSecondsToHMS(Math.abs(manualAdjustmentSeconds))}
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-[#F3E8FF]/50 px-4 py-3.5 relative group">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#7D707B]">Questões Resolvidas</p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openQuestionsEditor}
                  aria-label="Editar questões resolvidas"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#581C87] hover:bg-white/70 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" /> Editar
                </button>
              )}
            </div>
            <p className="tabular-nums font-editorial text-2xl font-semibold text-[#3B323A] mt-0.5">
              {formatIntPTBR(totalQuestions)}
            </p>
            <p className="tabular-nums text-[11px] text-[#7D707B] mt-0.5">
              Hoje: {workspace.todayQuestionsDone}/{workspace.planningConfig.dailyQuestionGoal}
              {questionStats.imported.total > 0
                ? ` · Hist: ${formatIntPTBR(questionStats.imported.total)}`
                : ''}
              {questionStats.imported.total > 0 && questionStats.system.total > 0
                ? ` · Sist: +${formatIntPTBR(questionStats.system.total)}`
                : ''}
            </p>
            {isAdmin && (
              <button type="button" className="mt-1 text-xs font-semibold text-[#581C87] hover:underline"
                onClick={() => {
                  setEditDailyGoal(workspace.planningConfig.dailyQuestionGoal);
                  setActiveEditor({ type: 'questionGoal' });
                }}>
                Editar meta diária
              </button>
            )}
          </div>

          <div className="rounded-2xl bg-[#DCFCE7]/50 px-4 py-3.5 relative group">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#7D707B]">Acertos & Erros</p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openQuestionsEditor}
                  aria-label="Editar acertos e erros"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#065F46] hover:bg-white/70 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" /> Editar
                </button>
              )}
            </div>
            <p className="tabular-nums font-editorial text-2xl font-semibold text-[#3B323A] mt-0.5">
              {globalAccuracyFormatted}
            </p>
            <p className="tabular-nums text-[11px] text-[#065F46]/90 mt-0.5">
              {formatIntPTBR(totalCorrect)} acertos · {formatIntPTBR(totalErrors)} erros
            </p>
          </div>

          {showDailyAverage && (
          <div id="dashboard-daily-average" className="rounded-2xl bg-[#FEF9C3]/65 px-4 py-3.5 relative group">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#7D707B]">Média Diária</p>
              <span className="text-[10px] font-semibold text-[#713F12]/80 bg-white/60 px-1.5 py-0.5 rounded">
                Baseado em logs
              </span>
            </div>
            <p className="tabular-nums font-editorial text-2xl font-semibold text-[#3B323A] mt-0.5">
              {formatSecondsToHMS(averageDailyStudySeconds)}
            </p>
            <p className="tabular-nums text-[11px] text-[#713F12]/90 mt-0.5">
              Média em {uniqueStudyDaysCount} dias com estudo
            </p>
          </div>
          )}
        </div>
        <button
          type="button"
          onClick={toggleDailyAverage}
          aria-expanded={showDailyAverage}
          className="mt-3 rounded-md px-2 py-1 text-xs font-semibold text-[#7D707B] hover:bg-[#F9F4F7]"
        >
          {showDailyAverage ? 'Ocultar média diária' : 'Mostrar média diária'}
        </button>
      </section>

      {/* Schedule Health Monitor */}
      <section className="laurea-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold"
                style={{ backgroundColor: healthStyles.bg, color: healthStyles.text }}
              >
                {scheduleHealth.status === 'no_prazo' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                {scheduleHealth.label}
              </span>
              <span className="text-xs text-[#7D707B] tabular-nums">
                Progresso real: <strong className="text-[#3B323A]">{scheduleHealth.actualCompletionPct}%</strong>
                {' · '}
                Meta esperada hoje: <strong className="text-[#3B323A]">{scheduleHealth.expectedCompletionPct}%</strong>
                {' · '}
                Ritmo necessário:{' '}
                <strong className="text-[#3B323A]">
                  {formatMinutesToHours(scheduleHealth.requiredDailyMinutes)}/dia
                </strong>
              </span>
            </div>
            <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">
              Monitor de Saúde do Cronograma
            </h2>
            <p className="text-sm text-[#7D707B]">{scheduleHealth.summary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="text-right hidden sm:block pr-2">
              <p className="text-[11px] font-medium text-[#7D707B]">Tópicos restantes</p>
              <p className="tabular-nums text-sm font-bold text-[#3B323A]">
                {scheduleHealth.remainingTopics} de {scheduleHealth.totalTopics}
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={onRecalculateSchedule}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  scheduleHealth.status === 'no_prazo' && scheduleHealth.overdueTasksCount === 0
                    ? 'border border-[#F3EAEF] bg-white text-[#3B323A] hover:bg-[#F9F4F7]'
                    : 'bg-[#EC4899] text-white hover:bg-[#DB2777] shadow-sm'
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recalcular Cronograma (Modo Atraso)
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Fila de Execução de Hoje */}
      <details open className="laurea-card group/daily p-6">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#9333EA] [&::-webkit-details-marker]:hidden">
          <h2 className="font-editorial text-xl font-semibold text-[#3B323A]">Fila de Execução de Hoje</h2>
          <span className="text-xs font-semibold text-[#7D707B] group-open/daily:hidden">Expandir</span>
          <span className="hidden text-xs font-semibold text-[#7D707B] group-open/daily:inline">Recolher</span>
        </summary>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-3 pb-4 border-b border-[#F3EAEF]">
          <div>
            <p className="text-xs text-[#7D707B] mt-0.5">
              Estudos agendados e revisões SRS vencendo hoje ({formatDatePTBR(today)})
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenDisciplines}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FEF08A] bg-[#FEF9C3]/75 px-3.5 py-1.5 text-xs font-semibold text-[#713F12] hover:bg-[#FEF9C3] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Bookmark className="h-3.5 w-3.5 text-[#CA8A04]" />
              Disciplinas & Destaques da Lei Seca
            </button>
            <button
              type="button"
              onClick={onOpenSRS}
              className="text-xs font-semibold text-[#9333EA] hover:underline whitespace-nowrap cursor-pointer"
            >
              Ver fila SRS ({srsDueToday.length})
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          {todayEvents.length === 0 && srsDueToday.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#F3EAEF] p-6 text-center">
              <BookOpen className="h-6 w-6 text-[#7D707B] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#3B323A]">
                Nenhuma tarefa pendente para hoje.
              </p>
              <p className="text-xs text-[#7D707B] mt-1">
                Importe um edital ou adicione um bloco no Calendário para começar.
              </p>
            </div>
          ) : (
            <>
              {todayEvents.map((ev: CalendarEvent) => {
                const sub = workspace.subjects.find((s) => s.id === ev.subjectId);
                const palette = sub ? getThemePalette(sub.color) : getThemePalette('lavender');
                return (
                  <div
                    key={ev.id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#F3EAEF] p-3.5 transition-colors ${
                      ev.completed ? 'bg-[#FFFDFB] opacity-70' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={ev.completed}
                        disabled={!isAdmin}
                        onChange={() => isAdmin && onToggleCalendarEvent(ev.id)}
                        aria-label={`Marcar "${ev.title}" como concluída`}
                        className={`laurea-checkbox mt-0.5 ${!isAdmin ? 'cursor-not-allowed opacity-60' : ''}`}
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold text-[#3B323A] ${
                            ev.completed ? 'line-through text-[#7D707B]' : ''
                          }`}
                        >
                          {ev.title}
                        </p>
                        <p className="text-xs text-[#7D707B] mt-0.5 tabular-nums">
                          {sub?.name ?? 'Estudo'} ·{' '}
                          {ev.type === 'revisao'
                            ? 'Revisão'
                            : ev.type === 'questoes'
                            ? 'Questões'
                            : 'Teoria'}{' '}
                          · {ev.durationMinutes} min
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pl-8 sm:pl-0">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openEventEditor(ev)}
                          aria-label={`Editar tarefa ${ev.title}`}
                          className="rounded-lg border border-[#F3EAEF] bg-white p-1.5 text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {sub && isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartStudy(sub.id, ev.topicId, '25/5', ev.id)}
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                            style={{ backgroundColor: palette.surface, color: palette.textOnSurface }}
                          >
                            <Play className="h-3 w-3 fill-current" /> 25/5
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartStudy(sub.id, ev.topicId, '50/10', ev.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] transition-colors cursor-pointer"
                          >
                            50/10
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

              {srsDueToday.map(({ subject, topic }) => {
                const attention = getTopicAttention(topic);
                return (
                  <div
                    key={`srs_today_${topic.id}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#E9D5FF] bg-[#F3E8FF]/45 p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#9333EA]">
                        Revisão Espaçada {topic.srs.redAlert ? '· Alerta Vermelho (D+3)' : '· Vencendo Hoje'}
                      </p>
                      <p className="text-sm font-semibold text-[#3B323A] mt-0.5 truncate">
                        {subject.name}: {topic.title}
                      </p>
                      <p className="text-xs text-[#7D707B] mt-0.5 tabular-nums">
                        Desempenho atual: {attention.accuracy !== null ? `${attention.accuracy}%` : 'Sem questões'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onStartStudy(subject.id, topic.id, '25/5')}
                        className="inline-flex items-center gap-1 rounded-full bg-[#9333EA] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#7E22CE] transition-colors cursor-pointer"
                      >
                        <Play className="h-3 w-3 fill-current" /> Revisar Agora
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </details>

      {/* Universal Quick Edit Modal for Dashboard Fields */}
      {activeEditor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[24px] border border-[#F3EAEF] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#F3EAEF]">
              <h3 className="font-editorial text-xl font-semibold text-[#3B323A]">
                {activeEditor.type === 'countdown' && 'Editar Contagem & Meta'}
                {activeEditor.type === 'hours' && 'Editar Horas Líquidas'}
                {activeEditor.type === 'questions' && 'Editar Questões, Acertos e Erros'}
                {activeEditor.type === 'questionGoal' && 'Meta diária de questões'}
                {activeEditor.type === 'event' && 'Editar Tarefa de Hoje'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveEditor(null)}
                className="p-1.5 rounded-lg text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {activeEditor.type === 'countdown' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdatePlanningConfig({
                    examTitle: editExamTitle.trim() || 'Concursos',
                    startDate: editStartDate,
                    examDate: editExamDate,
                    dailyQuestionGoal: Math.max(1, editDailyGoal),
                  });
                  setActiveEditor(null);
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                    Nome do Objetivo / Edital
                  </label>
                  <input
                    type="text"
                    value={editExamTitle}
                    onChange={(e) => setEditExamTitle(e.target.value)}
                    className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm text-[#3B323A]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                      Data de Início
                    </label>
                    <input
                      type="date"
                      value={editStartDate}
                      onChange={(e) => setEditStartDate(e.target.value)}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs text-[#3B323A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                      Data da Prova
                    </label>
                    <input
                      type="date"
                      value={editExamDate}
                      onChange={(e) => setEditExamDate(e.target.value)}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-xs text-[#3B323A]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                    Meta Diária de Questões
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editDailyGoal}
                    onChange={(e) => setEditDailyGoal(Number(e.target.value) || 1)}
                    className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm text-[#3B323A]"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveEditor(null)}
                    className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                  >
                    Salvar Alterações
                  </button>
                </div>
              </form>
            )}

            {activeEditor.type === 'hours' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const targetMins = Math.max(0, editHoursVal * 60 + editMinsVal);
                  onUpdateKpiTotals({ targetMinutes: targetMins });
                  setActiveEditor(null);
                }}
                className="space-y-3"
              >
                <p className="text-xs text-[#7D707B]">
                  Defina manualmente suas horas líquidas totais (útil para importar tempo estudado
                  fora da plataforma).
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">Horas</label>
                    <input
                      type="number"
                      min={0}
                      value={editHoursVal}
                      onChange={(e) => setEditHoursVal(Math.max(0, Number(e.target.value) || 0))}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#3B323A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                      Minutos
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={59}
                      value={editMinsVal}
                      onChange={(e) =>
                        setEditMinsVal(Math.min(59, Math.max(0, Number(e.target.value) || 0)))
                      }
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#3B323A]"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateKpiTotals({ resetAdjustments: true });
                      setActiveEditor(null);
                    }}
                    className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                  >
                    Zerar ajuste manual
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveEditor(null)}
                      className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              </form>
            )}

            {activeEditor.type === 'questionGoal' && (
              <form className="space-y-4" onSubmit={(event) => {
                event.preventDefault();
                if (!Number.isSafeInteger(editDailyGoal) || editDailyGoal < 1) return;
                onUpdatePlanningConfig({ dailyQuestionGoal: editDailyGoal });
                setActiveEditor(null);
              }}>
                <label className="block text-sm font-semibold text-[#7D707B]">
                  Questões por dia
                  <input type="number" min={1} required value={editDailyGoal || ''}
                    onChange={(event) => setEditDailyGoal(Number(event.target.value))}
                    className="mt-1 block w-full rounded-xl border border-[#F3EAEF] px-3 py-2" />
                </label>
                <button type="submit" className="rounded-xl bg-[#3B323A] px-4 py-2 text-sm font-semibold text-white">
                  Salvar meta
                </button>
              </form>
            )}

            {activeEditor.type === 'questions' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const safeTotal = Math.max(0, editQTotal);
                  const safeCorrect = Math.min(safeTotal, Math.max(0, editQCorrect));
                  onUpdateKpiTotals({
                    targetQuestionsTotal: safeTotal,
                    targetQuestionsCorrect: safeCorrect,
                    todayQuestionsDone: Math.max(0, editQToday),
                  });
                  setActiveEditor(null);
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                      Total
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editQTotal}
                      onChange={(e) => {
                        const nextTotal = Math.max(0, Number(e.target.value) || 0);
                        setEditQTotal(nextTotal);
                        if (editQCorrect > nextTotal) setEditQCorrect(nextTotal);
                      }}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#3B323A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#065F46] mb-1">
                      Acertos
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={editQTotal}
                      value={editQCorrect}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        if (val > editQTotal) setEditQTotal(val);
                        setEditQCorrect(val);
                      }}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#065F46]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#9D174D] mb-1">
                      Erros
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={Math.max(0, editQTotal - editQCorrect)}
                      onChange={(e) => {
                        const errs = Math.max(0, Number(e.target.value) || 0);
                        setEditQTotal(editQCorrect + errs);
                      }}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm font-semibold text-[#9D174D]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                    Questões resolvidas hoje
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editQToday}
                    onChange={(e) => setEditQToday(Math.max(0, Number(e.target.value) || 0))}
                    className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm text-[#3B323A]"
                  />
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateKpiTotals({ resetAdjustments: true });
                      setActiveEditor(null);
                    }}
                    className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                  >
                    Sincronizar com tópicos
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveEditor(null)}
                      className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              </form>
            )}





            {activeEditor.type === 'event' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateCalendarEvent(activeEditor.eventId, {
                    title: editEvTitle.trim() || 'Tarefa de Estudo',
                    date: editEvDate,
                    type: editEvType,
                    durationMinutes: Math.max(5, editEvDuration),
                  });
                  setActiveEditor(null);
                }}
                className="space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#7D707B] mb-1">Título</label>
                  <input
                    type="text"
                    value={editEvTitle}
                    onChange={(e) => setEditEvTitle(e.target.value)}
                    className="w-full rounded-xl border border-[#F3EAEF] px-3 py-2 text-sm text-[#3B323A]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">Data</label>
                    <input
                      type="date"
                      value={editEvDate}
                      onChange={(e) => setEditEvDate(e.target.value)}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-2 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">Tipo</label>
                    <select
                      value={editEvType}
                      onChange={(e) => setEditEvType(e.target.value as CalendarEventType)}
                      className="w-full rounded-xl border border-[#F3EAEF] px-2 py-2 text-xs"
                    >
                      <option value="estudo">Estudo</option>
                      <option value="questoes">Questões</option>
                      <option value="revisao">Revisão</option>
                      <option value="simulado">Simulado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#7D707B] mb-1">
                      Minutos
                    </label>
                    <input
                      type="number"
                      min={5}
                      value={editEvDuration}
                      onChange={(e) => setEditEvDuration(Number(e.target.value) || 30)}
                      className="tabular-nums w-full rounded-xl border border-[#F3EAEF] px-2 py-2 text-xs"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteCalendarEvent(activeEditor.eventId);
                      setActiveEditor(null);
                    }}
                    className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                  >
                    Excluir tarefa
                  </button>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveEditor(null)}
                      className="rounded-full border border-[#F3EAEF] px-4 py-2 text-xs font-semibold text-[#7D707B] cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="rounded-full bg-[#3B323A] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
