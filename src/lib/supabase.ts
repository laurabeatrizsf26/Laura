import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { PomodoroSession, WorkspaceState } from '../types';

// Build-time config (VITE_* env vars, e.g. set in Netlify), overridable at runtime via localStorage
const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {};
const readStored = (key: string) => {
  if (typeof window === 'undefined') return '';
  try {
    return (localStorage.getItem(key) || '').trim();
  } catch {
    return '';
  }
};
const isProductionSite = typeof window !== 'undefined' && window.location.origin === 'https://laurea-stud.netlify.app';
const configuredUrl = (env.VITE_SUPABASE_URL || '').trim();
const configuredKey = (env.VITE_SUPABASE_ANON_KEY || '').trim();
const storedUrl = isProductionSite
  ? (configuredUrl.replace(/\/$/, '') === 'https://bxqakcfivzwiapimiclv.supabase.co' ? configuredUrl : '')
  : readStored('laurea_supabase_url') || configuredUrl;
const storedKey = isProductionSite ? configuredKey : readStored('laurea_supabase_anon_key') || configuredKey;

const isValidUrl = (url: string) => {
  if (!url) return false;
  if (url === 'undefined' || url === 'null') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const isPlaceholderValue = (val: string) =>
  !val ||
  val === 'undefined' ||
  val === 'null' ||
  val.includes('MY_SUPABASE') ||
  val.includes('YOUR_PROJECT_ID') ||
  val.includes('YOUR_SUPABASE_ANON_KEY');

export const SUPABASE_URL = isValidUrl(storedUrl) ? storedUrl : '';
export const SUPABASE_ANON_KEY = (storedKey && !isPlaceholderValue(storedKey)) ? storedKey : '';

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL && SUPABASE_ANON_KEY && !isPlaceholderValue(SUPABASE_URL)
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: isProductionSite,
        autoRefreshToken: isProductionSite,
        detectSessionInUrl: false,
      },
    })
  : null;

export interface CloudSyncState {
  workspace: WorkspaceState;
  pomodoroSessions: PomodoroSession[];
  updatedAt: string;
  updatedBy: string;
}

const TABLE_NAME = (env.VITE_SUPABASE_TABLE || '').trim() || 'laurea_workspace';
const RECORD_ID = (env.VITE_SUPABASE_RECORD_ID || '').trim() || 'default';

/**
 * Loads workspace and pomodoro sessions from private Supabase cloud.
 */
export async function loadCloudWorkspace(): Promise<{
  data: { workspace: WorkspaceState; pomodoroSessions: PomodoroSession[] } | null;
  error: string | null;
}> {
  if (!supabase) {
    return { data: null, error: 'Supabase não está configurado.' };
  }

  try {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('workspace_data, pomodoro_sessions, updated_at, updated_by')
      .eq('id', RECORD_ID)
      .maybeSingle();

    if (error) {
      return { data: null, error: error.message };
    }

    if (!data || !data.workspace_data) {
      return { data: null, error: null };
    }

    return {
      data: {
        workspace: data.workspace_data as WorkspaceState,
        pomodoroSessions: Array.isArray(data.pomodoro_sessions)
          ? (data.pomodoro_sessions as PomodoroSession[])
          : [],
      },
      error: null,
    };
  } catch (err: unknown) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Falha na comunicação com o Supabase.',
    };
  }
}

/**
 * Saves workspace and pomodoro sessions directly to private Supabase cloud (no login gate).
 */
export async function saveCloudWorkspace(
  workspace: WorkspaceState,
  pomodoroSessions: PomodoroSession[],
  updatedBy = 'laurea-sync'
): Promise<{ success: boolean; error: string | null }> {
  if (!supabase) {
    return { success: false, error: 'Supabase não está configurado.' };
  }

  try {
    const payload = {
      id: RECORD_ID,
      workspace_data: workspace,
      pomodoro_sessions: pomodoroSessions,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
    };

    const { error } = await supabase.from(TABLE_NAME).upsert(payload, {
      onConflict: 'id',
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Erro ao salvar no Supabase.',
    };
  }
}

/**
 * Unique identifier for this client session to ignore self-broadcasts
 */
export const CLIENT_SESSION_ID =
  typeof window !== 'undefined'
    ? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    : 'server';

let activeRealtimeChannel: ReturnType<SupabaseClient['channel']> | null = null;
let authenticatedSync = false;
supabase?.auth.onAuthStateChange((_event, session) => {
  authenticatedSync = isProductionSite && Boolean(session);
});

/**
 * Subscribes to real-time changes in the laurea_workspace table and instant broadcast channels.
 * Automatically synchronizes desktop and mobile devices in real-time.
 */
export function subscribeToCloudWorkspace(
  onUpdate: (payload: {
    workspace: WorkspaceState;
    pomodoroSessions: PomodoroSession[];
    source: 'postgres' | 'broadcast';
  }) => void,
  onStatusChange?: (status: 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR') => void
) {
  if (!supabase) return () => {};

  if (activeRealtimeChannel) {
    try {
      supabase.removeChannel(activeRealtimeChannel);
    } catch {
      // ignore
    }
  }

  const channel = supabase
    .channel(
      authenticatedSync ? `laurea_private_sync_${RECORD_ID}` : `laurea_realtime_sync_${RECORD_ID}`,
      { config: { private: authenticatedSync } }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: TABLE_NAME,
        filter: `id=eq.${RECORD_ID}`,
      },
      (payload) => {
        if (payload.new && typeof payload.new === 'object') {
          const rec = payload.new as {
            workspace_data?: WorkspaceState;
            pomodoro_sessions?: PomodoroSession[];
          };
          if (rec.workspace_data) {
            onUpdate({
              workspace: rec.workspace_data,
              pomodoroSessions: Array.isArray(rec.pomodoro_sessions)
                ? rec.pomodoro_sessions
                : [],
              source: 'postgres',
            });
          }
        }
      }
    )
    .on('broadcast', { event: 'instant_sync' }, (eventPayload) => {
      const data = eventPayload.payload as {
        workspace?: WorkspaceState;
        pomodoroSessions?: PomodoroSession[];
        senderSessionId?: string;
      };
      // Ignore if broadcast originated from this device session
      if (data && data.senderSessionId !== CLIENT_SESSION_ID && data.workspace) {
        onUpdate({
          workspace: data.workspace,
          pomodoroSessions: Array.isArray(data.pomodoroSessions) ? data.pomodoroSessions : [],
          source: 'broadcast',
        });
      }
    })
    .subscribe((status) => {
      if (onStatusChange) {
        onStatusChange(status);
      }
    });

  activeRealtimeChannel = channel;

  return () => {
    try {
      supabase.removeChannel(channel);
      if (activeRealtimeChannel === channel) {
        activeRealtimeChannel = null;
      }
    } catch {
      // ignore
    }
  };
}

/**
 * Broadcasts local updates directly across the peer channel for instantaneous desktop-mobile reflection.
 */
export async function broadcastInstantSync(
  workspace: WorkspaceState,
  pomodoroSessions: PomodoroSession[]
) {
  if (!activeRealtimeChannel) return;
  try {
    await activeRealtimeChannel.send({
      type: 'broadcast',
      event: 'instant_sync',
      payload: {
        workspace,
        pomodoroSessions,
        senderSessionId: CLIENT_SESSION_ID,
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    // Non-blocking fallback to standard postgres sync
  }
}
