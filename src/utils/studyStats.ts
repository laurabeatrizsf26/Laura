import { PomodoroSession, StudySessionRecord, WorkspaceState } from '../types';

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
    .filter((s) => s.topicId === topicId)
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
    .filter((s) => s.subjectId === subjectId)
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
  const studySessions = workspace.studySessions ?? [];
  const studySessionSeconds = studySessions.reduce((sum, s) => sum + s.durationSeconds, 0);

  const pomMinutesByTopic = new Map<string, number>();
  let pomSeconds = 0;
  for (const sess of pomodoroSessions) {
    const mins = Math.max(0, sess.focusMinutes);
    pomSeconds += mins * 60;
    if (sess.topicId) {
      pomMinutesByTopic.set(sess.topicId, (pomMinutesByTopic.get(sess.topicId) ?? 0) + mins);
    }
  }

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
        pomSeconds +
        completedEventSeconds +
        residualTopicSeconds +
        offsetSeconds
    )
  );
}
