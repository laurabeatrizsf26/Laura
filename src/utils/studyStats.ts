import { PomodoroSession, StudySessionRecord, Subject, WorkspaceState } from '../types';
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
  for (const pomodoro of pomodoros) {
    if (!sessions.has(pomodoro.id) && Number.isFinite(Date.parse(pomodoro.completedAt))) {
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

/**
 * Computes total realized study seconds across the entire workspace dynamically
 * from stored studySessions, Pomodoro sessions, completed calendar blocks, and residual topic minutes.
 */
export function getWorkspaceTotalStudySeconds(
  workspace: WorkspaceState,
  pomodoroSessions: PomodoroSession[]
): number {
  const studySessions = getUnifiedStudySessions(workspace, pomodoroSessions);
  const studySessionSeconds = studySessions.reduce((sum, s) => sum + s.durationSeconds, 0);

  const pomMinutesByTopic = getPomodoroMinutesByTopic(studySessions);

  let completedEventSeconds = 0;
  for (const ev of workspace.calendarEvents) {
    if (ev.completed && ev.type !== 'prova') {
      completedEventSeconds += Math.max(0, ev.durationMinutes) * 60;
    }
  }

  let residualTopicSeconds = 0;
  for (const sub of workspace.subjects) {
    for (const topic of sub.topics) {
      const pomAlready = pomMinutesByTopic.get(topic.id) ?? 0;
      const residualMins = Math.max(0, topic.studyMinutes - pomAlready);
      residualTopicSeconds += residualMins * 60;
    }
  }

  const offsetSeconds = (workspace.kpiAdjustments?.minutesOffset ?? 0) * 60;

  return Math.max(
    0,
    Math.round(
      studySessionSeconds +
        completedEventSeconds +
        residualTopicSeconds +
        offsetSeconds
    )
  );
}
