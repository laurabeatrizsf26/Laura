import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Play,
  Plus,
  X,
  CheckCircle2,
  AlertTriangle,
  Calendar as CalendarIcon,
  Trash2,
  Pencil,
  Clock,
} from 'lucide-react';
import {
  CalendarEvent,
  CalendarEventType,
  ScheduleHealthReport,
  SessionResumeState,
  StudyModality,
  StudySessionRecord,
  WorkspaceState,
} from '../types';
import { addDaysISO, formatISODate, getTodayISO } from '../data/seedData';
import { formatCurrentMonthLabel, getWeekStartISO } from '../utils/editalEngine';
import { formatDatePTBR, formatSecondsToHMS, getThemePalette } from '../utils/theme';
import { PomodoroMode } from './PomodoroTimerModal';

interface CalendarViewProps {
  workspace: WorkspaceState;
  scheduleHealth: ScheduleHealthReport;
  savedSession?: SessionResumeState['calendar'];
  onUpdateSession?: (patch: Partial<NonNullable<SessionResumeState['calendar']>>) => void;
  onToggleEvent: (eventId: string) => void;
  onRescheduleEvent: (eventId: string, newDate: string) => void;
  onUpdateEvent: (eventId: string, patch: Partial<CalendarEvent>) => void;
  onAddManualEvent: (event: Omit<CalendarEvent, 'id'>) => void;
  onDeleteEvent: (eventId: string) => void;
  onRecalculateSchedule: () => void;
  onStartStudy: (subjectId: string, topicId?: string, mode?: PomodoroMode) => void;
  onUpdateExamDate: (examDate: string) => void;
  isAdmin?: boolean;
}

type CalendarMode = 'mensal' | 'semanal' | 'agenda';

const WEEKDAY_NAMES = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  workspace,
  scheduleHealth,
  savedSession,
  onUpdateSession,
  onToggleEvent,
  onRescheduleEvent,
  onUpdateEvent,
  onAddManualEvent,
  onDeleteEvent,
  onRecalculateSchedule,
  onStartStudy,
  onUpdateExamDate,
  isAdmin = true,
}) => {
  const today = getTodayISO();
  const viewMode: CalendarMode = savedSession?.viewMode ?? 'mensal';
  const selectedDayISO: string | null = savedSession?.selectedDayISO ?? today;
  const setViewMode = (mode: CalendarMode) => onUpdateSession?.({ viewMode: mode });
  const setSelectedDayISO = (iso: string | null) => onUpdateSession?.({ selectedDayISO: iso });

  const [anchorDate, setAnchorDate] = useState<Date>(() => {
    if (selectedDayISO && /^\d{4}-\d{2}-\d{2}$/.test(selectedDayISO)) {
      const [yy, mm, dd] = selectedDayISO.split('-').map(Number);
      return new Date(yy, mm - 1, dd);
    }
    return new Date();
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const [agendaDesc, setAgendaDesc] = useState(true);

  // Inline event editing inside drawer/agenda
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editType, setEditType] = useState<CalendarEventType>('estudo');
  const [editDuration, setEditDuration] = useState(50);
  const [editDate, setEditDate] = useState('');

  // Exam date inline editor
  const [editingExamDate, setEditingExamDate] = useState(false);
  const [examDateDraft, setExamDateDraft] = useState(workspace.planningConfig.examDate);

  // Manual event form inside Day Drawer
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<CalendarEventType>('estudo');
  const [newSubjectId, setNewSubjectId] = useState(workspace.subjects[0]?.id ?? '');
  const [newDuration, setNewDuration] = useState(50);

  const getEventStyle = (ev: CalendarEvent) => {
    if (ev.type === 'prova') {
      return { bg: '#EC4899', text: '#FFFFFF', border: '#DB2777' };
    }
    if (ev.type === 'simulado') {
      return { bg: '#FEF9C3', text: '#713F12', border: '#FDE047' };
    }
    if (ev.type === 'revisao') {
      return { bg: '#F3E8FF', text: '#581C87', border: '#D8B4FE' };
    }
    const sub = workspace.subjects.find((s) => s.id === ev.subjectId);
    const palette = sub ? getThemePalette(sub.color) : getThemePalette('pink');
    return { bg: palette.surface, text: palette.textOnSurface, border: palette.softBorder };
  };

  const monthDays = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const firstDow = firstOfMonth.getDay();
    const offset = firstDow === 0 ? -6 : 1 - firstDow;
    const gridStart = new Date(year, month, 1 + offset);

    const cells: Array<{ iso: string; dayNum: number; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart);
      dt.setDate(gridStart.getDate() + i);
      cells.push({
        iso: formatISODate(dt),
        dayNum: dt.getDate(),
        inMonth: dt.getMonth() === month,
      });
    }
    return cells;
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const anchorISO = formatISODate(anchorDate);
    const mondayISO = getWeekStartISO(anchorISO);
    return Array.from({ length: 7 }, (_, i) => addDaysISO(mondayISO, i));
  }, [anchorDate]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of workspace.calendarEvents) {
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  }, [workspace.calendarEvents]);

  const studySessionsByDate = useMemo(() => {
    const map: Record<string, StudySessionRecord[]> = {};
    for (const s of workspace.studySessions ?? []) {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    }
    for (const list of Object.values(map)) {
      list.sort((a, b) => (a.recordedTime || '00:00').localeCompare(b.recordedTime || '00:00'));
    }
    return map;
  }, [workspace.studySessions]);

  const subjectById = useMemo(() => {
    const map = new Map(workspace.subjects.map((s) => [s.id, s]));
    return map;
  }, [workspace.subjects]);

  const MODALITY_LABELS: Record<StudyModality, string> = {
    estudo: 'Estudo',
    questoes: 'Questões',
    revisao: 'Revisão',
    discursiva: 'Discursiva',
  };

  const getSessionLabel = (s: StudySessionRecord) => {
    const subName = s.subjectId ? subjectById.get(s.subjectId)?.name : undefined;
    return subName || s.originalSubjectName || s.originalCategory || MODALITY_LABELS[s.modality];
  };

  const handleNavigatePeriod = (dir: -1 | 1) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'mensal') {
        next.setMonth(prev.getMonth() + dir);
      } else if (viewMode === 'semanal') {
        next.setDate(prev.getDate() + dir * 7);
      } else {
        next.setDate(prev.getDate() + dir);
      }
      return next;
    });
  };

  const openDayDrawer = (iso: string) => {
    setSelectedDayISO(iso);
    setEditingEventId(null);
    setDrawerOpen(true);
  };

  const startEditEvent = (ev: CalendarEvent) => {
    setEditingEventId(ev.id);
    setEditTitle(ev.title);
    setEditType(ev.type);
    setEditDuration(ev.durationMinutes);
    setEditDate(ev.date);
  };

  const handleSaveEditEvent = (evId: string, e: React.FormEvent) => {
    e.preventDefault();
    onUpdateEvent(evId, {
      title: editTitle.trim() || 'Bloco de estudo',
      type: editType,
      durationMinutes: Math.max(5, editDuration),
      date: editDate,
    });
    setEditingEventId(null);
  };

  const handleAddEventSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDayISO || !newTitle.trim()) return;
    onAddManualEvent({
      date: selectedDayISO,
      title: newTitle.trim(),
      type: newType,
      subjectId:
        newType === 'estudo' || newType === 'questoes' || newType === 'revisao'
          ? newSubjectId
          : undefined,
      durationMinutes: Math.max(10, Number(newDuration) || 50),
      completed: false,
      isManual: true,
    });
    setNewTitle('');
  };

  const selectedDayEvents = selectedDayISO ? eventsByDate[selectedDayISO] ?? [] : [];
  const selectedDaySessions = selectedDayISO ? studySessionsByDate[selectedDayISO] ?? [] : [];
  const selectedDaySessionsSeconds = selectedDaySessions.reduce(
    (sum, s) => sum + s.durationSeconds,
    0
  );

  const agendaDates = useMemo(() => {
    const allDates = new Set<string>();
    workspace.calendarEvents.forEach((e) => allDates.add(e.date));
    (workspace.studySessions ?? []).forEach((s) => allDates.add(s.date));
    const sorted = Array.from(allDates).sort();
    return agendaDesc ? sorted.reverse() : sorted;
  }, [workspace.calendarEvents, workspace.studySessions, agendaDesc]);

  const anchorMonthValue = `${anchorDate.getFullYear()}-${String(
    anchorDate.getMonth() + 1
  ).padStart(2, '0')}`;

  return (
    <div className="space-y-6">
      {/* Header + Schedule Health Banner */}
      <section className="laurea-card p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              {scheduleHealth.status === 'no_prazo' ? (
                <span className="inline-flex items-center gap-1 text-[#065F46]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                  {scheduleHealth.label}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#9D174D]">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#EC4899]" />
                  {scheduleHealth.label} · {scheduleHealth.overdueTasksCount} tarefa(s) atrasada(s)
                </span>
              )}
              <span className="text-[#7D707B] tabular-nums">
                · Faltam {scheduleHealth.daysUntilExam} dias para a prova (
                {formatDatePTBR(workspace.planningConfig.examDate)})
              </span>
              {isAdmin && (
                editingExamDate ? (
                  <span className="inline-flex items-center gap-1.5">
                    <input
                      type="date"
                      value={examDateDraft}
                      onChange={(e) => setExamDateDraft(e.target.value)}
                      className="tabular-nums rounded-lg border border-[#F3EAEF] px-2 py-0.5 text-xs text-[#3B323A]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (examDateDraft) onUpdateExamDate(examDateDraft);
                        setEditingExamDate(false);
                      }}
                      className="rounded-lg bg-[#3B323A] px-2 py-0.5 text-[11px] text-white cursor-pointer"
                    >
                      Salvar
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setExamDateDraft(workspace.planningConfig.examDate);
                      setEditingExamDate(true);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9333EA] hover:underline cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" /> Editar data da prova
                  </button>
                )
              )}
            </div>
            <h1 className="font-editorial text-3xl font-semibold text-[#3B323A] mt-1">
              Calendário de Engenharia de Estudos
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && (
              <button
                type="button"
                onClick={onRecalculateSchedule}
                className="inline-flex items-center gap-2 rounded-full bg-[#EC4899] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DB2777] transition-colors shadow-sm cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Modo Atraso (Recalcular)
              </button>
            )}

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3EAEF]/70 border border-[#F3EAEF]">
              {(
                [
                  { id: 'mensal', label: 'Mensal' },
                  { id: 'semanal', label: 'Semanal' },
                  { id: 'agenda', label: 'Agenda' },
                ] as Array<{ id: CalendarMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    viewMode === m.id
                      ? 'bg-white text-[#3B323A] shadow-sm'
                      : 'text-[#7D707B] hover:text-[#3B323A]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Navigation & Legend */}
        <div className="mt-5 pt-4 border-t border-[#F3EAEF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigatePeriod(-1)}
              aria-label="Período anterior"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#F3EAEF] bg-white text-[#3B323A] hover:bg-[#F9F4F7] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-editorial text-lg font-semibold text-[#3B323A] min-w-[165px] text-center">
              {formatCurrentMonthLabel(anchorDate)}
            </span>
            <button
              type="button"
              onClick={() => handleNavigatePeriod(1)}
              aria-label="Próximo período"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#F3EAEF] bg-white text-[#3B323A] hover:bg-[#F9F4F7] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <input
              type="month"
              value={anchorMonthValue}
              aria-label="Ir para o mês"
              onChange={(e) => {
                const [y, m] = e.target.value.split('-').map(Number);
                if (y && m) {
                  setAnchorDate(new Date(y, m - 1, 1));
                }
              }}
              className="rounded-lg border border-[#F3EAEF] bg-white px-2.5 py-1 text-xs font-medium text-[#3B323A] tabular-nums"
            />
            <button
              type="button"
              onClick={() => setAnchorDate(new Date())}
              className="rounded-lg border border-[#F3EAEF] px-2.5 py-1 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
            >
              Hoje
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#7D707B]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DCFCE7] border border-[#10B981]" />
              Sessão Realizada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FCE7F3] border border-[#EC4899]" />
              Estudo / Questões
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F3E8FF] border border-[#9333EA]" />
              Revisão SRS
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FEF9C3] border border-[#EAB308]" />
              Simulado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EC4899]" />
              Dia da Prova
            </span>
          </div>
        </div>
      </section>

      {/* Calendar Views */}
      {viewMode === 'mensal' && (
        <section className="laurea-card p-4 sm:p-6 overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-7 gap-2 mb-2">
              {WEEKDAY_NAMES.map((name) => (
                <div
                  key={name}
                  className="text-center text-xs font-semibold text-[#7D707B] py-1"
                >
                  {name}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {monthDays.map((cell) => {
                const dayEvents = eventsByDate[cell.iso] ?? [];
                const daySessions = studySessionsByDate[cell.iso] ?? [];
                const daySessionsSeconds = daySessions.reduce(
                  (sum, s) => sum + s.durationSeconds,
                  0
                );
                const isToday = cell.iso === today;
                const hasOverdue = dayEvents.some(
                  (e) => !e.completed && e.type !== 'prova' && e.date < today
                );
                const combinedCount = dayEvents.length + daySessions.length;

                return (
                  <div
                    key={cell.iso}
                    onClick={() => openDayDrawer(cell.iso)}
                    onDragOver={(e) => {
                      if (isAdmin) e.preventDefault();
                    }}
                    onDrop={() => {
                      if (isAdmin && draggedEventId) {
                        onRescheduleEvent(draggedEventId, cell.iso);
                        setDraggedEventId(null);
                      }
                    }}
                    className={`min-h-[124px] rounded-2xl border p-2 transition-colors cursor-pointer flex flex-col ${
                      isToday
                        ? 'border-[#EC4899] bg-[#FCE7F3]/25'
                        : cell.inMonth
                        ? 'border-[#F3EAEF] bg-white hover:bg-[#FFFDFB]'
                        : 'border-[#F3EAEF]/60 bg-[#FFFDFB]/50 opacity-55'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <span
                        className={`tabular-nums text-xs font-bold ${
                          isToday ? 'text-[#EC4899]' : 'text-[#3B323A]'
                        }`}
                      >
                        {cell.dayNum}
                      </span>
                      <div className="flex items-center gap-1">
                        {daySessionsSeconds > 0 && (
                          <span className="tabular-nums rounded-md bg-[#DCFCE7] px-1.5 py-0.5 text-[9px] font-semibold text-[#065F46]">
                            {formatSecondsToHMS(daySessionsSeconds)}
                          </span>
                        )}
                        {hasOverdue && (
                          <span className="text-[10px] font-semibold text-[#EC4899]">Atraso</span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 overflow-hidden">
                      {dayEvents.slice(0, 2).map((ev) => {
                        const style = getEventStyle(ev);
                        return (
                          <div
                            key={ev.id}
                            draggable={isAdmin && ev.type !== 'prova'}
                            onDragStart={(e) => {
                              if (!isAdmin) return;
                              e.stopPropagation();
                              setDraggedEventId(ev.id);
                            }}
                            title={`${ev.title} (clique no dia para editar ou arraste)`}
                            className={`rounded-lg px-2 py-1 text-[11px] font-medium truncate border ${
                              ev.completed ? 'opacity-55 line-through' : ''
                            }`}
                            style={{
                              backgroundColor: style.bg,
                              color: style.text,
                              borderColor: style.border,
                            }}
                          >
                            {ev.title}
                          </div>
                        );
                      })}
                      {daySessions
                        .slice(0, Math.max(1, 3 - Math.min(2, dayEvents.length)))
                        .map((s) => (
                          <div
                            key={s.id}
                            title={`${s.recordedTime} · ${getSessionLabel(s)} · ${formatSecondsToHMS(
                              s.durationSeconds
                            )}`}
                            className="rounded-lg px-2 py-1 text-[11px] font-medium truncate border border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                          >
                            ✓ {s.recordedTime} {getSessionLabel(s)}
                          </div>
                        ))}
                      {combinedCount > 3 && (
                        <p className="text-[10px] font-semibold text-[#7D707B] pl-1">
                          +{combinedCount - 3} mais
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {viewMode === 'semanal' && (
        <section className="grid grid-cols-1 md:grid-cols-7 gap-3">
          {weekDays.map((iso, idx) => {
            const dayEvents = eventsByDate[iso] ?? [];
            const daySessions = studySessionsByDate[iso] ?? [];
            const daySec = daySessions.reduce((sum, s) => sum + s.durationSeconds, 0);
            const isToday = iso === today;
            return (
              <div
                key={iso}
                onClick={() => openDayDrawer(iso)}
                onDragOver={(e) => {
                  if (isAdmin) e.preventDefault();
                }}
                onDrop={() => {
                  if (isAdmin && draggedEventId) {
                    onRescheduleEvent(draggedEventId, iso);
                    setDraggedEventId(null);
                  }
                }}
                className={`laurea-card p-4 min-h-[280px] cursor-pointer flex flex-col ${
                  isToday ? 'ring-2 ring-[#EC4899]' : ''
                }`}
              >
                <div className="pb-2.5 mb-2.5 border-b border-[#F3EAEF] flex items-center justify-between">
                  <div>
                    <p className="text-[11px] font-semibold text-[#7D707B]">{WEEKDAY_NAMES[idx]}</p>
                    <p className="tabular-nums text-sm font-bold text-[#3B323A]">
                      {formatDatePTBR(iso).slice(0, 5)}
                    </p>
                  </div>
                  <div className="text-right">
                    {isToday && <span className="block text-[10px] font-bold text-[#EC4899]">Hoje</span>}
                    {daySec > 0 && (
                      <span className="block text-[10px] font-semibold text-[#065F46] tabular-nums">
                        {formatSecondsToHMS(daySec)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-2 flex-1">
                  {dayEvents.length === 0 && daySessions.length === 0 ? (
                    <p className="text-[11px] text-[#7D707B]/70">Dia livre</p>
                  ) : (
                    <>
                      {dayEvents.map((ev) => {
                        const style = getEventStyle(ev);
                        return (
                          <div
                            key={ev.id}
                            draggable={isAdmin && ev.type !== 'prova'}
                            onDragStart={(e) => {
                              if (!isAdmin) return;
                              e.stopPropagation();
                              setDraggedEventId(ev.id);
                            }}
                            className={`rounded-xl border p-2.5 text-xs ${
                              ev.completed ? 'opacity-60 line-through' : ''
                            }`}
                            style={{
                              backgroundColor: style.bg,
                              color: style.text,
                              borderColor: style.border,
                            }}
                          >
                            <p className="font-semibold leading-snug">{ev.title}</p>
                            <p className="tabular-nums text-[10px] opacity-80 mt-1">
                              {ev.durationMinutes} min
                            </p>
                          </div>
                        );
                      })}
                      {daySessions.map((s) => (
                        <div
                          key={s.id}
                          className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-xs text-[#065F46]"
                        >
                          <p className="font-semibold leading-snug">
                            ✓ {s.recordedTime} · {getSessionLabel(s)}
                          </p>
                          <p className="text-[10px] opacity-85 truncate mt-0.5">
                            {s.originalContent || 'Conteúdo não especificado'}
                          </p>
                          <p className="tabular-nums text-[10px] font-semibold mt-1">
                            {formatSecondsToHMS(s.durationSeconds)}
                          </p>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}

      {viewMode === 'agenda' && (
        <section className="laurea-card p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F3EAEF]">
            <p className="text-xs font-medium text-[#7D707B]">
              Exibindo {agendaDates.length} dia(s) com blocos planejados ou sessões realizadas
            </p>
            <button
              type="button"
              onClick={() => setAgendaDesc((v) => !v)}
              className="rounded-full border border-[#F3EAEF] bg-[#FFFDFB] px-3 py-1 text-xs font-semibold text-[#3B323A] hover:border-[#EC4899] cursor-pointer"
            >
              Ordem: {agendaDesc ? 'Mais recentes primeiro' : 'Cronológica crescente'}
            </button>
          </div>
          {agendaDates.length === 0 ? (
            <p className="text-sm text-[#7D707B]">Nenhum evento ou sessão registrada no calendário.</p>
          ) : (
            agendaDates.map((iso) => {
              const items = eventsByDate[iso] ?? [];
              const daySessions = studySessionsByDate[iso] ?? [];
              const daySec = daySessions.reduce((sum, s) => sum + s.durationSeconds, 0);
              const isPast = iso < today;
              return (
                <div key={iso} className="border-b border-[#F3EAEF] pb-4 last:border-b-0">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <h3 className="font-editorial text-lg font-semibold text-[#3B323A] tabular-nums">
                        {formatDatePTBR(iso)} {iso === today ? '· Hoje' : ''}
                      </h3>
                      {daySec > 0 && (
                        <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46] tabular-nums">
                          Estudado: {formatSecondsToHMS(daySec)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openDayDrawer(iso)}
                      className="text-xs font-semibold text-[#9333EA] hover:underline cursor-pointer"
                    >
                      Editar / Gerenciar dia
                    </button>
                  </div>
                  <div className="space-y-2">
                    {daySessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#065F46] tabular-nums">
                            ✓ {s.recordedTime} · {MODALITY_LABELS[s.modality]} · {getSessionLabel(s)}
                          </p>
                          <p className="text-sm font-semibold text-[#3B323A] mt-0.5">
                            {s.originalContent || (
                              <span className="italic font-normal text-[#7D707B]">
                                Conteúdo não especificado
                              </span>
                            )}
                          </p>
                          {s.complementaryNotes && (
                            <p className="text-xs text-[#713F12] mt-0.5">{s.complementaryNotes}</p>
                          )}
                        </div>
                        <span className="shrink-0 rounded-lg bg-white border border-[#A7F3D0] px-2.5 py-1 text-xs font-semibold text-[#065F46] tabular-nums self-start sm:self-auto">
                          {formatSecondsToHMS(s.durationSeconds)}
                        </span>
                      </div>
                    ))}
                    {items.map((ev) => {
                      const style = getEventStyle(ev);
                      return (
                        <div
                          key={ev.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[#F3EAEF] bg-[#FFFDFB] p-3"
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              disabled={!isAdmin}
                              checked={ev.completed}
                              onChange={() => isAdmin && onToggleEvent(ev.id)}
                              className={`laurea-checkbox ${!isAdmin ? 'cursor-default opacity-80' : ''}`}
                            />
                            <div>
                              <p
                                className={`text-sm font-semibold ${
                                  ev.completed ? 'line-through text-[#7D707B]' : 'text-[#3B323A]'
                                }`}
                              >
                                {ev.title}
                              </p>
                              <p className="text-xs text-[#7D707B] tabular-nums">
                                <span
                                  className="inline-block w-2 h-2 rounded-full mr-1.5"
                                  style={{
                                    backgroundColor: style.bg,
                                    border: `1px solid ${style.border}`,
                                  }}
                                />
                                {ev.durationMinutes} min
                                {isPast && !ev.completed && ev.type !== 'prova' ? ' · Atrasada' : ''}
                              </p>
                            </div>
                          </div>

                          {isAdmin && (
                            <div className="flex items-center gap-2 self-start sm:self-auto">
                              <button
                                type="button"
                                onClick={() => {
                                  openDayDrawer(iso);
                                  startEditEvent(ev);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[#F3EAEF] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                              >
                                <Pencil className="h-3 w-3" /> Editar
                              </button>
                              {ev.subjectId && (
                                <button
                                  type="button"
                                  onClick={() => onStartStudy(ev.subjectId!, ev.topicId, '25/5')}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FCE7F3] px-3.5 py-1.5 text-xs font-semibold text-[#9D174D] hover:bg-[#FBCFE8] cursor-pointer"
                                >
                                  <Play className="h-3 w-3 fill-current" /> Iniciar Estudo
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {/* Day Drawer */}
      {drawerOpen && selectedDayISO && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#3B323A]/25 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-[#FFFDFB] h-full border-l border-[#F3EAEF] p-6 overflow-y-auto shadow-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#F3EAEF]">
                <div>
                  <p className="text-xs font-semibold text-[#EC4899] flex items-center gap-1.5">
                    <CalendarIcon className="h-3.5 w-3.5" /> Drawer do Dia
                  </p>
                  <h2 className="font-editorial text-2xl font-semibold text-[#3B323A] tabular-nums mt-0.5">
                    {formatDatePTBR(selectedDayISO)}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Fechar Drawer do Dia"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3EAEF] bg-white text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Realized Study Sessions on this day */}
              {selectedDaySessions.length > 0 && (
                <div className="mt-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-[#065F46] flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      Sessões Realizadas ({selectedDaySessions.length})
                    </h3>
                    <span className="text-xs font-bold text-[#065F46] tabular-nums">
                      {formatSecondsToHMS(selectedDaySessionsSeconds)}
                    </span>
                  </div>
                  {selectedDaySessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5]/75 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#065F46]">
                        <span className="tabular-nums">
                          {s.recordedTime} · {MODALITY_LABELS[s.modality]}
                        </span>
                        <span className="tabular-nums">
                          {formatSecondsToHMS(s.durationSeconds)}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#3B323A]">{getSessionLabel(s)}</p>
                      <p className="text-xs text-[#7D707B]">
                        {s.originalContent || (
                          <span className="italic">Conteúdo não especificado</span>
                        )}
                      </p>
                      {s.complementaryNotes && (
                        <p className="rounded-lg bg-[#FEF9C3]/80 px-2 py-1 text-[11px] text-[#713F12]">
                          {s.complementaryNotes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Tasks on this day */}
              <div className="mt-5 space-y-3">
                <h3 className="text-xs font-semibold text-[#7D707B]">
                  Blocos Agendados ({selectedDayEvents.length})
                </h3>
                {selectedDayEvents.length === 0 ? (
                  <p className="text-xs text-[#7D707B] rounded-2xl border border-dashed border-[#F3EAEF] p-4">
                    Nenhuma tarefa agendada para esta data.
                  </p>
                ) : (
                  selectedDayEvents.map((ev) => {
                    const style = getEventStyle(ev);
                    const isEditing = editingEventId === ev.id;
                    return (
                      <div
                        key={ev.id}
                        className="rounded-2xl border border-[#F3EAEF] bg-white p-3.5 space-y-2.5"
                      >
                        {isEditing ? (
                          <form
                            onSubmit={(e) => handleSaveEditEvent(ev.id, e)}
                            className="space-y-2.5"
                          >
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full rounded-xl border border-[#F3EAEF] px-2.5 py-1.5 text-xs font-semibold"
                            />
                            <div className="grid grid-cols-3 gap-2">
                              <input
                                type="date"
                                value={editDate}
                                onChange={(e) => setEditDate(e.target.value)}
                                className="tabular-nums rounded-xl border border-[#F3EAEF] px-2 py-1 text-[11px]"
                              />
                              <select
                                value={editType}
                                onChange={(e) => setEditType(e.target.value as CalendarEventType)}
                                className="rounded-xl border border-[#F3EAEF] px-2 py-1 text-[11px]"
                              >
                                <option value="estudo">Estudo</option>
                                <option value="questoes">Questões</option>
                                <option value="revisao">Revisão</option>
                                <option value="simulado">Simulado</option>
                                <option value="prova">Prova</option>
                              </select>
                              <input
                                type="number"
                                min={5}
                                value={editDuration}
                                onChange={(e) => setEditDuration(Number(e.target.value) || 30)}
                                className="tabular-nums rounded-xl border border-[#F3EAEF] px-2 py-1 text-[11px]"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingEventId(null)}
                                className="text-[11px] text-[#7D707B] px-2 py-1 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                className="rounded-lg bg-[#3B323A] px-3 py-1 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                Salvar
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  disabled={!isAdmin}
                                  checked={ev.completed}
                                  onChange={() => isAdmin && onToggleEvent(ev.id)}
                                  className={`laurea-checkbox mt-0.5 ${!isAdmin ? 'cursor-default opacity-80' : ''}`}
                                />
                                <div>
                                  <p
                                    className={`text-xs font-semibold ${
                                      ev.completed ? 'line-through text-[#7D707B]' : 'text-[#3B323A]'
                                    }`}
                                  >
                                    {ev.title}
                                  </p>
                                  <span
                                    className="inline-block mt-1 rounded-md px-2 py-0.5 text-[10px] font-semibold"
                                    style={{ backgroundColor: style.bg, color: style.text }}
                                  >
                                    {ev.type.toUpperCase()} · {ev.durationMinutes} min
                                  </span>
                                </div>
                              </div>
                              {isAdmin && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => startEditEvent(ev)}
                                    aria-label="Editar tarefa"
                                    className="text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  {ev.type !== 'prova' && (
                                    <button
                                      type="button"
                                      onClick={() => onDeleteEvent(ev.id)}
                                      aria-label="Excluir tarefa"
                                      className="text-[#7D707B] hover:text-[#EC4899] cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>

                            {isAdmin && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F3EAEF]">
                                {ev.subjectId ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDrawerOpen(false);
                                      onStartStudy(ev.subjectId!, ev.topicId, '25/5');
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#3B323A] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#524650] cursor-pointer"
                                  >
                                    <Play className="h-3 w-3 fill-current" /> Iniciar Cronômetro
                                  </button>
                                ) : (
                                  <span />
                                )}

                                {ev.type !== 'prova' && (
                                  <input
                                    type="date"
                                    value={ev.date}
                                    aria-label="Reagendar para outra data"
                                    onChange={(e) => {
                                      if (e.target.value) {
                                        onRescheduleEvent(ev.id, e.target.value);
                                      }
                                    }}
                                    className="tabular-nums rounded-lg border border-[#F3EAEF] px-2 py-1 text-[11px] text-[#7D707B]"
                                  />
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add Manual Event */}
              {isAdmin && (
                <form
                  onSubmit={handleAddEventSubmit}
                  className="mt-6 pt-5 border-t border-[#F3EAEF] space-y-3"
                >
                  <h3 className="text-xs font-semibold text-[#3B323A]">
                    Adicionar Bloco Manual Neste Dia
                  </h3>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Título da atividade..."
                    className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2 text-xs text-[#3B323A]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as CalendarEventType)}
                      className="rounded-xl border border-[#F3EAEF] bg-white px-2.5 py-2 text-xs text-[#3B323A]"
                    >
                      <option value="estudo">Estudo Teórico</option>
                      <option value="questoes">Questões</option>
                      <option value="revisao">Revisão Espaçada</option>
                      <option value="simulado">Simulado</option>
                    </select>
                    <input
                      type="number"
                      min={10}
                      step={5}
                      value={newDuration}
                      onChange={(e) => setNewDuration(Number(e.target.value) || 50)}
                      className="tabular-nums rounded-xl border border-[#F3EAEF] bg-white px-2.5 py-2 text-xs text-[#3B323A]"
                      placeholder="Minutos"
                    />
                  </div>
                  {newType !== 'simulado' && workspace.subjects.length > 0 && (
                    <select
                      value={newSubjectId}
                      onChange={(e) => setNewSubjectId(e.target.value)}
                      className="w-full rounded-xl border border-[#F3EAEF] bg-white px-2.5 py-2 text-xs text-[#3B323A]"
                    >
                      {workspace.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-[#EC4899] py-2.5 text-xs font-semibold text-white hover:bg-[#DB2777] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Agendar Evento
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
