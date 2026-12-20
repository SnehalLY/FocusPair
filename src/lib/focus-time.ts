import type { FocusSession } from "./types";

export function calculateRemaining(session:FocusSession, now=Date.now()){
  if(session.status!=="running"||!session.started_at)return session.remaining_seconds??session.duration_seconds;
  const elapsed=Math.max(0,Math.floor((now-new Date(session.started_at).getTime())/1000));
  return Math.max(0,session.duration_seconds-elapsed);
}
