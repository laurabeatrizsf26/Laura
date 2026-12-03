import { CalendarEvent, PomodoroSession, StudySessionRecord, Subject, WorkspaceState } from '../types';
import { formatISODate } from '../data/seedData';

export function toPomodoroStudyRecord(
  session: PomodoroSession,
  durationSeconds = session.focusMinutes * 60
): StudySessionRecord {
  const completedAt = new Date(session.completedAt);
  return {
    id: session.id,
    pomodoroSessionId: session.id,
    date: formatISODate(completedAt),
    recordedTime: completedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    durationSeconds,
    modality: 'estudo',
    subjectId: session.subjectId,
    topicId: session.topicId,
    originalSubjectName: session.subjectName,
    originalContent: session.topicTitle ?? null,
    originalCategory: 'Pomodoro',
    originalRecordText: `Pomodoro (${session.mode})`,
    complementaryNotes: session.notes,
  };
}

export function adjustPomodoroTopicMinutes(subjects: Subject[], session: PomodoroSession, delta: number) {
  if (!session.topicId || !delta) return subjects;
  return subjects.map((subject) => subject.id === session.subjectId ? {
    ...subject,
    topics: subject.topics.map((topic) => topic.id === session.topicId ? {
      ...topic,
      studyMinutes: Math.max(0, topic.studyMinutes + delta),
    } : topic),
  } : subject);
}

export function getUnifiedStudySessions(workspace: WorkspaceState, pomodoros: PomodoroSession[]) {
  const sessions = new Map((workspace.studySessions ?? []).map((session) => [session.id, session]));
  const linkedPomodoros = new Set([...sessions.values()].map((session) => session.pomodoroSessionId));
  for (const pomodoro of pomodoros) {
    if (!linkedPomodoros.has(pomodoro.id) && !sessions.has(pomodoro.id) && Number.isFinite(Date.parse(pomodoro.completedAt))) {
      sessions.set(pomodoro.id, toPomodoroStudyRecord(pomodoro));
    }
  }
  return [...sessions.values()];
}

export function getPomodoroMinutesByTopic(sessions: StudySessionRecord[]) {
  const minutesByTopic = new Map<string, number>();
  for (const session of sessions) {
    if (!session.pomodoroSessionId || !session.topicId) continue;
    const minutes = Math.max(1, Math.round(session.durationSeconds / 60));
    minutesByTopic.set(session.topicId, (minutesByTopic.get(session.topicId) ?? 0) + minutes);
  }
  return minutesByTopic;
}

/**
 * Computes exact realized study seconds for a specific topic without double counting
 * Pomodoro sessions or multi-topic auxiliary associations.
 */
export function getTopicRealizedSeconds(
  topicId: string,
  baseTopicMinutes: number,
  studySessions?: StudySessionRecord[]
): number {
  const sessionsSec = (studySessions ?? [])
    .filter((s) => !s.pomodoroSessionId && s.topicId === topicId)
    .reduce((sum, s) => sum + s.durationSeconds, 0);
  return Math.max(0, Math.round(baseTopicMinutes * 60)) + sessionsSec;
}

/**
 * Computes exact realized study seconds for a specific subject without double counting.
 */
export function getSubjectRealizedSeconds(
  subjectId: string,
  topics: Array<{ id: string; studyMinutes: number }>,
  studySessions?: StudySessionRecord[]
): number {
  const topicMinutesSec = topics.reduce(
    (sum, t) => sum + Math.max(0, Math.round(t.studyMinutes * 60)),
    0
  );
  const sessionsSec = (studySessions ?? [])
    .filter((s) => !s.pomodoroSessionId && s.subjectId === subjectId)
    .reduce((sum, s) => sum + s.durationSeconds, 0);
  return topicMinutesSec + sessionsSec;
}

export function getCalendarStudySeconds(
  event: CalendarEvent,
  sessions: StudySessionRecord[],
  calendarEvents: CalendarEvent[],
): number {
  if (!event.completed || event.type === 'prova') return 0;
  if (sessions.some((session) => session.calendarEventId === event.id)) return 0;

  // Older Pomodoros can only be matched when there's a single candidate task.
  if (event.topicId && sessions.some((session) =>
    !session.calendarEventId && session.pomodoroSessionId &&
    session.topicId === event.topicId && session.subjectId === event.subjectId &&
    session.date === event.date
  ) && !calendarEvents.some((other) =>
    other.id !== event.id && other.type !== 'prova' && other.topicId === event.topicId &&
    other.subjectId === event.subjectId && other.date === event.date
  )) return 0;

  return Math.max(0, event.durationMinutes) * 60;
}

export function getRecordedStudyTime(workspace: WorkspaceState, studySessions: StudySessionRecord[]) {
  const records = [...studySessions];
  const pomodoroMinutes = getPomodoroMinutesByTopic(studySessions);
  const subjectNames = new Map(workspace.subjects.map((subject) => [subject.id, subject.name]));

  for (const event of workspace.calendarEvents) {
    const durationSeconds = getCalendarStudySeconds(event, studySessions, workspace.calendarEvents);
    if (!durationSeconds) continue;
    records.push({
      id: `calendar-${event.id}`,
      date: event.date,
      recordedTime: '',
      durationSeconds,
      modality: event.type === 'questoes' || event.type === 'revisao' ? event.type : 'estudo',
      subjectId: event.subjectId,
      topicId: event.topicId,
      originalSubjectName: subjectNames.get(event.subjectId ?? '') ?? null,
      originalContent: event.title,
      originalCategory: 'Calendário',
      originalRecordText: 'Bloco concluído no calendário',
      complementaryNotes: event.notes,
    });
  }

  for (const subject of workspace.subjects) {
    for (const topic of subject.topics) {
      const minutes = topic.studyMinutes - (pomodoroMinutes.get(topic.id) ?? 0);
      if (minutes <= 0) continue;
      records.push({
        id: `topic-${subject.id}-${topic.id}`,
        date: topic.dataConclusao || topic.dataInicio || workspace.planningConfig.startDate,
        recordedTime: '',
        durationSeconds: minutes * 60,
        modality: 'estudo',
        subjectId: subject.id,
        topicId: topic.id,
        originalSubjectName: subject.name,
        originalContent: topic.title,
        originalCategory: 'Tempo manual do tópico',
        originalRecordText: 'Tempo acumulado atribuído à data registrada no tópico ou ao início do plano',
      });
    }
  }
  return records.filter((record) => Number.isFinite(record.durationSeconds) && record.durationSeconds > 0);
}

/**
 * Computes total realized study seconds across the entire workspace dynamically
 * from stored studySessions, Pomodoro sessions, completed calendar blocks, and residual topic minutes.
 */
export function getWorkspaceTotalStudySeconds(
  workspace: WorkspaceState,
  pomodoroSessions: PomodoroSession[]
): number {
  const records = getRecordedStudyTime(workspace, getUnifiedStudySessions(workspace, pomodoroSessions));
  const recordedSeconds = records.reduce((total, record) => total + record.durationSeconds, 0);
  const offsetSeconds = (workspace.kpiAdjustments?.minutesOffset ?? 0) * 60;
  return Math.max(0, Math.round(recordedSeconds + offsetSeconds));
}
