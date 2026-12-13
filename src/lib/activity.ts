import type { Session, User } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

const SESSION_STORAGE_KEY = "electricity-ledger.activity-session";
let lastPageView: { path: string; at: number } | null = null;

type StoredActivitySession = {
  id: string;
  userId: string;
  lastSignInAt: string | null;
};

export type AccountAccessType = "sign_in" | "sign_out";

/** Token refreshes and restored browser sessions are not new sign-ins. */
export function authEventToAccountAccess(event: string): AccountAccessType | null {
  if (event === "SIGNED_IN") return "sign_in";
  if (event === "SIGNED_OUT") return "sign_out";
  return null;
}

export function normaliseActionName(eventType: string): string {
  const action = eventType
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 81);
  return /^[a-z][a-z0-9_]{1,80}$/.test(action) ? action : "completed_action";
}

export function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Device not recorded";
  const device = /iPhone/i.test(userAgent)
    ? "iPhone"
    : /iPad/i.test(userAgent)
      ? "iPad"
      : /Android/i.test(userAgent)
        ? "Android device"
        : /Windows/i.test(userAgent)
          ? "Windows computer"
          : /Macintosh|Mac OS X/i.test(userAgent)
            ? "Mac"
            : /Linux/i.test(userAgent)
              ? "Linux computer"
              : "Other device";
  const browser = /Edg\//i.test(userAgent)
    ? "Edge"
    : /Firefox\//i.test(userAgent)
      ? "Firefox"
      : /Chrome|CriOS/i.test(userAgent)
        ? "Chrome"
        : /Safari/i.test(userAgent)
          ? "Safari"
          : "Other browser";
  return `${device} · ${browser}`;
}

function activitySessionKey(user: User): string {
  const lastSignInAt = user.last_sign_in_at ?? null;
  try {
    const stored = JSON.parse(
      window.localStorage.getItem(SESSION_STORAGE_KEY) ?? "null",
    ) as StoredActivitySession | null;
    if (
      stored?.id &&
      stored.userId === user.id &&
      stored.lastSignInAt === lastSignInAt
    ) {
      return stored.id;
    }
  } catch {
    // A damaged or unavailable local entry is replaced with a fresh identifier.
  }

  const fresh: StoredActivitySession = {
    id: window.crypto.randomUUID(),
    userId: user.id,
    lastSignInAt,
  };
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(fresh));
  } catch {
    // The random identifier still de-duplicates this page's access callbacks.
  }
  return fresh.id;
}

async function currentSession(session?: Session | null): Promise<Session | null> {
  if (session !== undefined) return session;
  const { data, error } = await supabase.auth.getSession();
  return error ? null : data.session;
}

export async function recordAccountAccess(
  eventType: AccountAccessType,
  session?: Session | null,
): Promise<boolean> {
  const activeSession = await currentSession(session);
  if (!activeSession?.user) return false;
  const sessionKey = activitySessionKey(activeSession.user);
  const { error } = await supabase.rpc("record_account_access_event", {
    p_event_type: eventType,
    p_session_key: sessionKey,
    p_user_agent: window.navigator.userAgent,
  });
  if (eventType === "sign_out") {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Signing out must continue even when browser storage is unavailable.
    }
  }
  return !error;
}

export async function recordUserActivity(
  eventType: "page_view" | "action",
  details: { pagePath?: string; actionName?: string; metadata?: Record<string, unknown> } = {},
): Promise<boolean> {
  const activeSession = await currentSession();
  if (!activeSession?.user) return false;
  const sessionKey = activitySessionKey(activeSession.user);
  const { error } = await supabase.rpc("record_user_activity_event", {
    p_event_type: eventType,
    p_session_key: sessionKey,
    ...(details.pagePath !== undefined ? { p_page_path: details.pagePath } : {}),
    ...(details.actionName !== undefined ? { p_action_name: details.actionName } : {}),
    p_metadata: (JSON.parse(JSON.stringify(details.metadata ?? {})) || {}) as Json,
  });
  return !error;
}

export async function recordPageView(pagePath: string): Promise<boolean> {
  const now = Date.now();
  if (lastPageView?.path === pagePath && now - lastPageView.at < 1500) return true;
  lastPageView = { path: pagePath, at: now };
  return recordUserActivity("page_view", { pagePath });
}

export async function recordUserAction(
  actionName: string,
  metadata: Record<string, unknown> = {},
): Promise<boolean> {
  return recordUserActivity("action", {
    actionName: normaliseActionName(actionName),
    pagePath: window.location.pathname,
    metadata,
  });
}
