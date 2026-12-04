import React, { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Clock,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertTriangle,
  CalendarCheck2,
  Palette,
  Eye,
  Settings,
  X,
} from 'lucide-react';
import { AppTab, NotificationSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  pendingNotificationsCount: number;
  overdueTasksCount: number;
  srsDueTodayCount: number;
  dailyQuestionsDone: number;
  dailyQuestionGoal: number;
  notificationSettings: NotificationSettings;
  onUpdateNotificationSettings: (next: Partial<NotificationSettings>) => void;
  onRequestBrowserPermission: () => Promise<void>;
  onOpenPomodoro: () => void;
  pomodoroRunning: boolean;
  pomodoroFormattedTime: string;
  onNavigateToSRS: () => void;
  onNavigateToOverdue: () => void;
  onOpenDesignStudio: (section?: 'cores' | 'papel' | 'fontes' | 'estilo' | 'capa') => void;
  isAdmin?: boolean;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'dashboard', label: 'Visão Geral' },
  { id: 'importar', label: 'Importar Edital' },
  { id: 'edital', label: 'Disciplinas & Edital' },
  { id: 'calendario', label: 'Calendário' },
  { id: 'flashcards', label: 'Flashcards' },
  { id: 'analytics', label: 'Raio-X & Simulados' },
  { id: 'historico', label: 'Histórico' },
  { id: 'configuracoes', label: 'Configurações' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  pendingNotificationsCount: totalPending,
  overdueTasksCount,
  srsDueTodayCount,
  dailyQuestionsDone,
  dailyQuestionGoal,
  notificationSettings,
  onUpdateNotificationSettings,
  onRequestBrowserPermission,
  onOpenPomodoro,
  pomodoroRunning,
  pomodoroFormattedTime,
  onNavigateToSRS,
  onNavigateToOverdue,
  onOpenDesignStudio,
  isAdmin = true,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const remainingQuestions = Math.max(0, dailyQuestionGoal - dailyQuestionsDone);
  const today = new Date().toDateString();
  const storageKey = 'laurea-dismissed-reminders';
  const [dismissed, setDismissed] = useState<{ day: string; items: Record<string, number> }>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (saved?.day === today && saved.items) return saved;
    } catch {
      // Keep the panel usable when browser storage is unavailable.
    }
    return { day: today, items: {} };
  });
  const reminders = [
    {
      id: 'reviews', label: 'revisões SRS', version: srsDueTodayCount, pending: srsDueTodayCount,
      title: `Revisões SRS para Hoje: ${srsDueTodayCount}`,
      description: 'Clique para abrir sua fila de repetição espaçada.',
      Icon: CalendarCheck2, style: 'bg-[#F3E8FF]/60', iconStyle: 'text-[#9333EA]',
      navigate: onNavigateToSRS,
    },
    {
      id: 'overdue', label: 'tarefas em atraso', version: overdueTasksCount, pending: overdueTasksCount,
      title: `${overdueTasksCount} tarefa(s) em atraso`,
      description: 'Use o Modo Atraso no calendário para redistribuir sem perder o prazo.',
      Icon: AlertTriangle, style: 'bg-[#FCE7F3]/70', iconStyle: 'text-[#EC4899]',
      navigate: onNavigateToOverdue,
    },
    {
      id: 'goal', label: 'meta de questões', version: dailyQuestionGoal, pending: Number(remainingQuestions > 0),
      title: `Meta de Questões: ${dailyQuestionsDone}/${dailyQuestionGoal} hoje`,
      description: remainingQuestions > 0
        ? `Faltam ${remainingQuestions} questões para bater a meta diária.`
        : 'Meta diária de questões concluída.',
      Icon: CheckCircle2, style: 'bg-[#FEF9C3]/65', iconStyle: 'text-[#EAB308]',
    },
  ].filter(({ id, pending }) => id !== 'overdue' || pending > 0);
  const dismissedToday = dismissed.day === today ? dismissed.items : {};
  const visibleReminders = reminders.filter(({ id, version }) => version > (dismissedToday[id] ?? -1));
  const pendingNotificationsCount = totalPending - reminders
    .filter(({ id, version }) => version <= (dismissedToday[id] ?? -1))
    .reduce((count, reminder) => count + reminder.pending, 0);

  const dismissReminders = (selected: typeof reminders) => {
    const items = { ...dismissedToday };
    for (const { id, version } of selected) items[id] = version;
    const next = { day: today, items };
    setDismissed(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The current panel still reflects the dismissal.
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#F3EAEF] bg-[#FFFDFB]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 py-2.5 sm:py-3.5">
        {/* Zone 1: Brand Wordmark & Role Badge */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="font-editorial text-[22px] sm:text-[26px] font-semibold tracking-tight text-[#3B323A] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EC4899] rounded-lg px-0.5 sm:px-1"
          >
            Läurea<span className="text-[#EC4899]">.</span>
          </button>
          {!isAdmin && (
            <span
              title="Acesso em modo convidado: somente leitura."
              className="inline-flex items-center gap-1 rounded-full bg-[#FEF9C3] border border-[#FDE047] px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-[#854D0E] shadow-xs whitespace-nowrap"
            >
              <Eye className="h-3 w-3 text-[#CA8A04]" />
              <span className="hidden xs:inline">Modo Visualização</span>
              <span className="xs:hidden">Leitura</span>
            </span>
          )}
        </div>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Navegação principal"
          className="hidden lg:flex items-center gap-4 xl:gap-6 text-[13px] xl:text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#3B323A] font-semibold'
                    : 'text-[#7D707B] hover:text-[#3B323A]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] rounded-full bg-[#EC4899]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Design Studio + Notification Bell + Primary Pomodoro CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenDesignStudio('papel')}
            title="Alterar papel de fundo, cores e fontes"
            aria-label="Personalizar Design e Papel de Fundo"
            className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[#F3EAEF] bg-white text-[#EC4899] hover:border-[#FBCFE8] hover:bg-[#FCE7F3]/40 transition-colors cursor-pointer"
          >
            <Palette className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          </button>

          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label={`Central de Notificações (${pendingNotificationsCount} pendências)`}
              className="relative flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[#F3EAEF] bg-white text-[#3B323A] hover:border-[#FBCFE8] hover:bg-[#FCE7F3]/40 transition-colors cursor-pointer"
            >
              <Bell className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              {pendingNotificationsCount > 0 && (
                <span className="tabular-nums absolute -top-1 -right-1 flex h-4 min-w-[16px] sm:h-5 sm:min-w-[20px] items-center justify-center rounded-full bg-[#EC4899] px-1 text-[10px] sm:text-[11px] font-bold text-white shadow-sm">
                  {pendingNotificationsCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="fixed inset-x-3 top-[60px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-3 w-auto sm:w-[340px] max-h-[calc(100vh-80px)] overflow-y-auto rounded-[22px] border border-[#F3EAEF] bg-white p-4 sm:p-5 shadow-xl z-50">
                <div className="flex items-center justify-between pb-3 border-b border-[#F3EAEF]">
                  <h3 className="font-editorial text-lg font-semibold text-[#3B323A]">
                    Central de Lembretes
                  </h3>
                  {visibleReminders.length > 0 && (
                    <button
                      type="button"
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-[#9D174D] hover:bg-[#FCE7F3]"
                      onClick={() => {
                        if (window.confirm('Limpar todos os lembretes desta lista?')) {
                          dismissReminders(visibleReminders);
                        }
                      }}
                    >
                      Limpar tudo
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-2.5">
                  {visibleReminders.length === 0 && (
                    <p role="status" className="py-2 text-xs text-[#7D707B]">Nenhuma notificação na lista.</p>
                  )}
                  {visibleReminders.map((reminder) => {
                    const { id, label, title, description, Icon, style, iconStyle, navigate } = reminder;
                    return (
                      <div key={id} className={`flex items-start gap-2 rounded-2xl p-3 ${style}`}>
                        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconStyle}`} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          {navigate ? (
                            <button
                              type="button"
                              className="text-left text-xs font-semibold text-[#3B323A] hover:underline"
                              onClick={() => {
                                setNotifOpen(false);
                                navigate();
                              }}
                            >
                              {title}
                            </button>
                          ) : (
                            <p className="text-xs font-semibold text-[#3B323A]">{title}</p>
                          )}
                          <p className="mt-0.5 text-[11px] text-[#7D707B]">{description}</p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Limpar lembrete de ${label}`}
                          title="Limpar lembrete"
                          className="shrink-0 rounded-lg p-1.5 text-[#7D707B] hover:bg-white hover:text-[#9D174D]"
                          onClick={() => dismissReminders([reminder])}
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Preferences */}
                <div className="mt-4 pt-3 border-t border-[#F3EAEF] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#3B323A]">Alerta sonoro suave</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNotificationSettings({ soundEnabled: !notificationSettings.soundEnabled })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        notificationSettings.soundEnabled
                          ? 'bg-[#DCFCE7] text-[#065F46]'
                          : 'bg-[#F3EAEF] text-[#7D707B]'
                      }`}
                    >
                      {notificationSettings.soundEnabled ? (
                        <>
                          <Volume2 className="h-3.5 w-3.5" /> Ativo
                        </>
                      ) : (
                        <>
                          <VolumeX className="h-3.5 w-3.5" /> Mudo
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#3B323A]">Notificações do navegador</span>
                    <button
                      type="button"
                      onClick={onRequestBrowserPermission}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        notificationSettings.browserEnabled
                          ? 'bg-[#DCFCE7] text-[#065F46]'
                          : 'bg-[#FCE7F3] text-[#9D174D] hover:bg-[#FBCFE8]'
                      }`}
                    >
                      {notificationSettings.browserEnabled ? 'Permitido' : 'Ativar'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="daily-reminder-time" className="text-xs font-medium text-[#3B323A]">
                      Lembrete diário
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="daily-reminder-time"
                        type="time"
                        value={notificationSettings.dailyReminderTime}
                        onChange={(e) =>
                          onUpdateNotificationSettings({ dailyReminderTime: e.target.value })
                        }
                        className="tabular-nums rounded-lg border border-[#F3EAEF] bg-[#FFFDFB] px-2 py-1 text-xs text-[#3B323A]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNotificationSettings({
                            dailyReminderEnabled: !notificationSettings.dailyReminderEnabled,
                          })
                        }
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          notificationSettings.dailyReminderEnabled
                            ? 'bg-[#F3E8FF] text-[#581C87]'
                            : 'bg-[#F3EAEF] text-[#7D707B]'
                        }`}
                      >
                        {notificationSettings.dailyReminderEnabled ? 'Ligado' : 'Pausado'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* PWA Install Action */}
          <PWAInstallButton />

          {/* Pomodoro Action */}
          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenPomodoro}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-[#3B323A] px-2.5 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-[#524650] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
            >
              <Clock className="h-3.5 w-3.5 text-[#FCE7F3]" />
              <span className="tabular-nums hidden sm:inline">
                {pomodoroRunning ? `Foco · ${pomodoroFormattedTime}` : 'Modo Pomodoro'}
              </span>
              <span className="tabular-nums sm:hidden">
                {pomodoroRunning ? pomodoroFormattedTime : 'Foco'}
              </span>
            </button>
          ) : (
            <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#FFFDFB] border border-[#F3EAEF] px-3 py-1.5 text-xs text-[#7D707B]">
              <Clock className="h-3.5 w-3.5 text-[#EC4899]" />
              <span>Pomodoro (Admin)</span>
            </div>
          )}

          {/* Settings Tab Button */}
          <button
            type="button"
            onClick={() => onSelectTab('configuracoes')}
            title="Configurações e Sincronização"
            aria-label="Configurações"
            className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border transition-colors cursor-pointer ${
              activeTab === 'configuracoes'
                ? 'border-[#EC4899] bg-[#FCE7F3] text-[#9D174D]'
                : 'border-[#F3EAEF] bg-white text-[#7D707B] hover:border-[#FBCFE8] hover:bg-[#FCE7F3]/40 hover:text-[#3B323A]'
            }`}
          >
            <Settings className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          </button>
        </div>
      </div>

      {/* Mobile Nav */}
      <div className="flex lg:hidden items-center gap-2 overflow-x-auto px-4 pb-2.5 pt-0.5 border-t border-[#F3EAEF]/70">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#FCE7F3] text-[#9D174D] font-semibold'
                  : 'text-[#7D707B] hover:bg-[#F3EAEF]/50'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
