import React from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  X,
  Minimize2,
  Maximize2,
  BookOpen,
  Coffee,
  Clock,
} from 'lucide-react';
import { PomodoroSession, Subject } from '../types';
import { getThemePalette } from '../utils/theme';
import { isPomodoroMode, type PomodoroMode } from '../utils/pomodoroMode';

export type { PomodoroMode } from '../utils/pomodoroMode';
export type PomodoroPhase = 'focus' | 'break';

interface PomodoroTimerModalProps {
  isOpen: boolean;
  isMinimized: boolean;
  onClose: () => void;
  onToggleMinimize: () => void;
  subjects: Subject[];
  selectedSubjectId: string;
  selectedTopicId: string;
  onSelectSubject: (subjectId: string) => void;
  onSelectTopic: (topicId: string) => void;
  mode: PomodoroMode;
  onChangeMode: (mode: PomodoroMode) => void;
  phase: PomodoroPhase;
  secondsLeft: number;
  totalPhaseSeconds: number;
  isRunning: boolean;
  onToggleRun: () => void;
  onReset: () => void;
  onCompleteSessionNow: () => void;
  sessionNotes: string;
  onChangeNotes: (notes: string) => void;
  recentSessions: PomodoroSession[];
}

export function formatTimerMMSS(totalSeconds: number): string {
  const mins = Math.floor(Math.max(0, totalSeconds) / 60);
  const secs = Math.max(0, totalSeconds) % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PomodoroTimerModal: React.FC<PomodoroTimerModalProps> = ({
  isOpen,
  isMinimized,
  onClose,
  onToggleMinimize,
  subjects,
  selectedSubjectId,
  selectedTopicId,
  onSelectSubject,
  onSelectTopic,
  mode,
  onChangeMode,
  phase,
  secondsLeft,
  totalPhaseSeconds,
  isRunning,
  onToggleRun,
  onReset,
  onCompleteSessionNow,
  sessionNotes,
  onChangeNotes,
  recentSessions,
}) => {
  const activeSubject = subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0];
  const activeTopics = activeSubject?.topics ?? [];
  const activeTopic = activeTopics.find((t) => t.id === selectedTopicId) ?? activeTopics[0];
  const palette = activeSubject ? getThemePalette(activeSubject.color) : getThemePalette('pink');

  const progressPct =
    totalPhaseSeconds > 0
      ? Math.min(100, Math.max(0, ((totalPhaseSeconds - secondsLeft) / totalPhaseSeconds) * 100))
      : 0;

  if (!isOpen && !isRunning) return null;

  // Minimized floating timer dock
  if (isMinimized || (!isOpen && isRunning)) {
    return (
      <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-2xl border border-[#F3EAEF] bg-white px-4 py-3 shadow-lg">
        <div
          className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0"
          style={{ backgroundColor: phase === 'focus' ? palette.surface : '#DCFCE7' }}
        >
          {phase === 'focus' ? (
            <BookOpen className="h-4 w-4" style={{ color: palette.accent }} />
          ) : (
            <Coffee className="h-4 w-4 text-[#10B981]" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-[#7D707B] truncate max-w-[160px]">
            {phase === 'focus' ? activeSubject?.name ?? 'Foco' : 'Pausa de descanso'}
          </p>
          <p className="tabular-nums text-base font-bold text-[#3B323A]">
            {formatTimerMMSS(secondsLeft)}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleRun}
          aria-label={isRunning ? 'Pausar Pomodoro' : 'Retomar Pomodoro'}
          className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FCE7F3] text-[#EC4899] hover:bg-[#FBCFE8] transition-colors cursor-pointer"
        >
          {isRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={onToggleMinimize}
          aria-label="Expandir Pomodoro"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#F3EAEF] text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B323A]/30 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pomodoro-modal-title"
    >
      <div className="w-full max-w-[680px] rounded-[28px] border border-[#F3EAEF] bg-[#FFFDFB] p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#7D707B]">
              Ciclo de alta concentração · Registro automático no banco de dados
            </p>
            <h2
              id="pomodoro-modal-title"
              className="font-editorial text-2xl font-semibold text-[#3B323A] mt-1"
            >
              Modo Pomodoro Jurídico
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleMinimize}
              title="Minimizar para barra flutuante"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3EAEF] bg-white text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar janela Pomodoro"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3EAEF] bg-white text-[#7D707B] hover:text-[#3B323A] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode & Subject Selectors */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#7D707B] mb-1.5">
              Cadência do Ciclo
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#F9F4F7] border border-[#F3EAEF]">
              <button
                type="button"
                onClick={() => onChangeMode('25/5')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === '25/5'
                    ? 'bg-white text-[#3B323A] shadow-sm'
                    : 'text-[#7D707B] hover:text-[#3B323A]'
                }`}
              >
                25 / 5 min (Clássico)
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('50/10')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === '50/10'
                    ? 'bg-white text-[#3B323A] shadow-sm'
                    : 'text-[#7D707B] hover:text-[#3B323A]'
                }`}
              >
                50 / 10 min (Imersão)
              </button>
            </div>
            <form
              key={mode}
              className="mt-2 grid grid-cols-2 gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                const customMode = `${data.get('focus')}/${data.get('rest')}`;
                if (isPomodoroMode(customMode) && customMode !== mode) onChangeMode(customMode);
              }}
            >
              <label className="text-xs font-medium text-[#7D707B]">
                Ação (min)
                <input aria-label="Minutos de ação" name="focus" type="number" min={1} max={9999}
                  required defaultValue={mode.split('/')[0]} className="mt-1 w-full rounded-lg border border-[#F3EAEF] px-2 py-1" />
              </label>
              <label className="text-xs font-medium text-[#7D707B]">
                Repouso (min)
                <input aria-label="Minutos de repouso" name="rest" type="number" min={1} max={9999}
                  required defaultValue={mode.split('/')[1]} className="mt-1 w-full rounded-lg border border-[#F3EAEF] px-2 py-1" />
              </label>
              <button type="submit" className="col-span-2 rounded-lg bg-[#F9F4F7] px-2 py-2 text-xs font-semibold">
                Aplicar tempos
              </button>
            </form>
          </div>

          <div>
            <label htmlFor="pom-subject" className="block text-xs font-semibold text-[#7D707B] mb-1.5">
              Disciplina Vinculada
            </label>
            <select
              id="pom-subject"
              value={activeSubject?.id ?? ''}
              onChange={(e) => onSelectSubject(e.target.value)}
              className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2.5 text-sm font-medium text-[#3B323A] focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="pom-topic" className="block text-xs font-semibold text-[#7D707B] mb-1.5">
            Tópico Específico
          </label>
          <select
            id="pom-topic"
            value={activeTopic?.id ?? ''}
            onChange={(e) => onSelectTopic(e.target.value)}
            className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3 py-2.5 text-sm text-[#3B323A] focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40"
          >
            {activeTopics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.title}
              </option>
            ))}
          </select>
        </div>

        {/* Center Timer Face */}
        <div
          className="mt-6 rounded-[24px] border border-[#F3EAEF] p-6 text-center transition-colors"
          style={{
            backgroundColor: phase === 'focus' ? `${palette.surface}66` : '#DCFCE766',
          }}
        >
          <div className="text-xs font-semibold tracking-wide text-[#7D707B]">
            {phase === 'focus' ? 'Bloco de Estudo Focado' : 'Intervalo Regenerativo'}
          </div>
          <div className="tabular-nums font-editorial text-6xl sm:text-7xl font-semibold text-[#3B323A] my-3 tracking-tight">
            {formatTimerMMSS(secondsLeft)}
          </div>
          <div className="mx-auto max-w-md h-2 rounded-full bg-white/80 overflow-hidden border border-[#F3EAEF]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                backgroundColor: phase === 'focus' ? palette.accent : '#10B981',
              }}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onToggleRun}
              className="inline-flex items-center gap-2 rounded-full bg-[#3B323A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#524650] transition-colors cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Pause className="h-4 w-4" /> Pausar
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" /> Iniciar Sessão
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#F3EAEF] bg-white px-4 py-2.5 text-xs font-semibold text-[#3B323A] hover:bg-[#F9F4F7] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reiniciar
            </button>

            {phase === 'focus' && (
              <button
                type="button"
                onClick={onCompleteSessionNow}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-2.5 text-xs font-semibold text-[#065F46] hover:bg-[#BBF7D0]/60 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Concluir & Registrar Tempo
              </button>
            )}
          </div>
        </div>

        {/* Optional Note */}
        <div className="mt-4">
          <label htmlFor="pom-notes" className="block text-xs font-semibold text-[#7D707B] mb-1">
            Anotação rápida da sessão (opcional)
          </label>
          <input
            id="pom-notes"
            type="text"
            value={sessionNotes}
            onChange={(e) => onChangeNotes(e.target.value)}
            placeholder="Ex: Li arts. 37 a 41 da CF e fiz 15 questões FCC..."
            className="w-full rounded-xl border border-[#F3EAEF] bg-white px-3.5 py-2 text-sm text-[#3B323A] placeholder:text-[#7D707B]/60 focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40"
          />
        </div>

        {/* Recent Database Sessions */}
        <div className="mt-6 pt-4 border-t border-[#F3EAEF]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-[#3B323A] flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#EC4899]" />
              Últimas Sessões Registradas no Banco
            </h3>
            <span className="tabular-nums text-xs text-[#7D707B]">
              {recentSessions.length} sessão(ões)
            </span>
          </div>

          {recentSessions.length === 0 ? (
            <p className="text-xs text-[#7D707B]">
              Nenhuma sessão registrada ainda. Ao finalizar um bloco, o tempo será salvo automaticamente.
            </p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {recentSessions.slice(0, 6).map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#F3EAEF] bg-white px-3.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#3B323A] truncate">
                      {sess.subjectName}
                      {sess.topicTitle ? ` · ${sess.topicTitle}` : ''}
                    </p>
                    <p className="text-[11px] text-[#7D707B]">
                      Ciclo {sess.mode} · {new Date(sess.completedAt).toLocaleString('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <span className="tabular-nums font-bold text-[#EC4899] shrink-0">
                    +{sess.focusMinutes} min
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
