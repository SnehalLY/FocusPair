"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useCircle } from "./circle-provider";
import type { FocusSession } from "@/lib/types";
import { calculateRemaining } from "@/lib/focus-time";
import { NoCircle } from "./page-state";

type Presence = { name: string; label: string; status: string };
type FocusChannel = ReturnType<ReturnType<typeof createClient>["channel"]>;

export function FocusRoom() {
  const { circle } = useCircle();
  const [session, setSession] = useState<FocusSession | null>(null);
  const [remaining, setRemaining] = useState(1500);
  const [duration, setDuration] = useState(1500);
  const [label, setLabel] = useState("Dynamic Programming");
  const [people, setPeople] = useState<Presence[]>([]);
  const [message, setMessage] = useState("Room ready");
  const [userId, setUserId] = useState("");
  const channelRef = useRef<FocusChannel | null>(null);
  const subscribedChannelRef = useRef<FocusChannel | null>(null);
  const sessionRef = useRef<FocusSession | null>(null);
  const durationRef = useRef(duration);
  const labelRef = useRef(label);
  const presenceNameRef = useRef("You");

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    labelRef.current = label;
  }, [label]);

  const reconstruct = useCallback((value: FocusSession | null) => {
    sessionRef.current = value;
    setSession(value);
    if (!value) {
      setRemaining(durationRef.current);
      return;
    }
    setLabel(value.label);
    setDuration(value.duration_seconds);
    durationRef.current = value.duration_seconds;
    setRemaining(calculateRemaining(value));
  }, []);

  useEffect(() => {
    const circleId = circle?.id;
    if (!circleId) return;

    const supabase = createClient();
    let cancelled = false;
    let effectChannel: FocusChannel | null = null;

    async function connect() {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (cancelled) return;
      if (userError || !user) {
        setMessage("Unable to connect your focus presence. Please sign in again.");
        return;
      }

      setUserId(user.id);
      const name = user.user_metadata.display_name ?? user.email?.split("@")[0] ?? "Friend";
      presenceNameRef.current = name;

      const { data, error: sessionError } = await supabase
        .from("focus_sessions")
        .select("*")
        .eq("circle_id", circleId)
        .in("status", ["running", "paused"])
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (cancelled) return;
      if (sessionError) setMessage(sessionError.message);
      else reconstruct(data as FocusSession | null);

      const channel = supabase.channel(`focus-room-${circleId}`, {
        config: {
          presence: { key: user.id },
          broadcast: { self: true },
        },
      });
      effectChannel = channel;
      subscribedChannelRef.current = null;
      channelRef.current = channel;

      channel
        .on("presence", { event: "sync" }, () => {
          if (cancelled) return;
          const state = channel.presenceState<Presence>();
          setPeople(Object.values(state).flat());
        })
        .on("broadcast", { event: "focus-change" }, ({ payload }) => {
          if (!cancelled) reconstruct(payload as FocusSession);
        })
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "focus_sessions",
            filter: `circle_id=eq.${circleId}`,
          },
          (payload) => {
            if (cancelled) return;
            const next = payload.new && Object.keys(payload.new).length ? payload.new : null;
            reconstruct(next as FocusSession | null);
          },
        );

      if (cancelled) {
        await supabase.removeChannel(channel);
        return;
      }

      channel.subscribe(async (status) => {
        if (cancelled || channelRef.current !== channel) return;
        if (status === "SUBSCRIBED") {
          subscribedChannelRef.current = channel;
          setMessage("Focus room connected");
          const currentSession = sessionRef.current;
          await channel.track({
            name,
            label: currentSession?.label ?? labelRef.current,
            status: currentSession?.status ?? "online",
          });
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          if (subscribedChannelRef.current === channel) subscribedChannelRef.current = null;
        }
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setMessage("Focus room connection was interrupted. Refresh to reconnect.");
        }
      });
    }

    void connect();

    return () => {
      cancelled = true;
      const channel = effectChannel;
      if (subscribedChannelRef.current === channel) subscribedChannelRef.current = null;
      if (channelRef.current === channel) channelRef.current = null;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [circle?.id, reconstruct]);

  useEffect(() => {
    if (session?.status !== "running") return;
    const id = setInterval(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(id);
  }, [session?.status]);

  useEffect(() => {
    if (session?.status !== "running" || remaining !== 0) return;
    const active = session;
    void (async () => {
      await createClient()
        .from("focus_sessions")
        .update({ status: "finished", ended_at: new Date().toISOString(), remaining_seconds: 0 })
        .eq("id", active.id);
      sessionRef.current = null;
      setSession(null);
      setMessage("Session complete — beautiful work ✦");
    })();
  }, [remaining, session]);

  if (!circle) return <NoCircle />;

  const activeCircleId = circle.id;
  const min = Math.floor(remaining / 60).toString().padStart(2, "0");
  const sec = (remaining % 60).toString().padStart(2, "0");

  async function publish(next: FocusSession) {
    reconstruct(next);
    const channel = channelRef.current;
    if (!channel || subscribedChannelRef.current !== channel) return false;
    await channel.send({ type: "broadcast", event: "focus-change", payload: next });
    if (channelRef.current !== channel || subscribedChannelRef.current !== channel) return false;
    await channel.track({ name: presenceNameRef.current, label: next.label, status: next.status });
    return true;
  }

  async function start() {
    if (!userId) {
      setMessage("Still connecting your profile. Try again in a moment.");
      return;
    }
    const supabase = createClient();
    if (session?.status === "paused") {
      const nextStart = new Date(Date.now() - (duration - remaining) * 1000).toISOString();
      const { data, error } = await supabase
        .from("focus_sessions")
        .update({ status: "running", started_at: nextStart, paused_at: null, remaining_seconds: null, label })
        .eq("id", session.id)
        .select("*")
        .single();
      if (error) setMessage(error.message);
      else {
        const synced = await publish(data as FocusSession);
        setMessage(synced ? "Session resumed and synced" : "Session resumed; live room is still connecting");
      }
      return;
    }

    const { data, error } = await supabase
      .from("focus_sessions")
      .insert({ circle_id: activeCircleId, owner_id: userId, label, duration_seconds: duration, started_at: new Date().toISOString(), status: "running" })
      .select("*")
      .single();
    if (error) setMessage(error.message);
    else {
      const synced = await publish(data as FocusSession);
      setMessage(synced ? "Session started for everyone" : "Session started; live room is still connecting");
    }
  }

  async function pause() {
    if (!session) return;
    const { data, error } = await createClient()
      .from("focus_sessions")
      .update({ status: "paused", paused_at: new Date().toISOString(), remaining_seconds: remaining })
      .eq("id", session.id)
      .select("*")
      .single();
    if (error) setMessage(error.message);
    else {
      const synced = await publish(data as FocusSession);
      setMessage(synced ? "Paused at the same moment for your circle" : "Session paused; live room is still connecting");
    }
  }

  async function reset() {
    if (session) {
      const { error } = await createClient()
        .from("focus_sessions")
        .update({ status: "finished", ended_at: new Date().toISOString() })
        .eq("id", session.id);
      if (error) {
        setMessage(error.message);
        return;
      }
    }
    sessionRef.current = null;
    setSession(null);
    setRemaining(duration);
    setMessage("Timer reset");
  }

  async function finish() {
    if (session) {
      const { error } = await createClient()
        .from("focus_sessions")
        .update({ status: "finished", ended_at: new Date().toISOString(), remaining_seconds: 0 })
        .eq("id", session.id);
      if (error) {
        setMessage(error.message);
        return;
      }
    }
    sessionRef.current = null;
    setSession(null);
    setRemaining(0);
    setMessage("Session complete — beautiful work ✦");
  }

  function preset(seconds: number) {
    if (session?.status === "running") return;
    setDuration(seconds);
    durationRef.current = seconds;
    setRemaining(seconds);
  }

  return (
    <div className="stack">
      <div className="page-title">
        <p className="eyebrow">Live room · {circle.name}</p>
        <h1>Make time feel tangible</h1>
        <p className="muted">State changes are synchronized; every browser calculates the countdown locally.</p>
      </div>
      <section className="card focus-room-card">
        <div className="card-head">
          <div>
            <p className="eyebrow">Shared focus room</p>
            <h2>{session?.status === "running" ? "Deep work in progress" : "What are we working on?"}</h2>
          </div>
          <span className="chip"><span className="dot" />{session?.status ?? "ready"}</span>
        </div>
        <div className="focus-setup-row">
          <input className="input" value={label} onChange={(event) => setLabel(event.target.value)} disabled={session?.status === "running"} aria-label="Focus session label" />
          <div className="focus-presets" aria-label="Focus duration">
            {[25, 50, 90].map((minutes) => (
              <button className={`btn ${duration === minutes * 60 ? "btn-primary" : "btn-soft"}`} key={minutes} onClick={() => preset(minutes * 60)}>{minutes}m</button>
            ))}
          </div>
        </div>
        <div className="flip-clock" aria-label={`${min} minutes ${sec} seconds remaining`}>
          <div className="flip-digits"><span className="flip-digit">{min[0]}</span><span className="flip-digit">{min[1]}</span></div>
          <span className="flip-colon">:</span>
          <div className="flip-digits"><span className="flip-digit">{sec[0]}</span><span className="flip-digit">{sec[1]}</span></div>
        </div>
        <div className="timer-actions">
          {session?.status === "running" ? (
            <button className="btn btn-primary" onClick={() => void pause()}>Ⅱ Pause together</button>
          ) : (
            <button className="btn btn-primary" onClick={() => void start()}>▶ {session?.status === "paused" ? "Resume" : "Start session"}</button>
          )}
          <button className="btn btn-soft" onClick={() => void reset()}>↺ Reset</button>
          <button className="btn btn-ghost" onClick={() => void finish()}>Finish</button>
        </div>
        <p className="status" style={{ textAlign: "center", marginTop: "1rem" }} aria-live="polite">{message}</p>
        <div className="member-strip">
          {people.length ? people.map((person, index) => (
            <article className="member" key={`${person.name}-${index}`}>
              <span className="avatar">{person.name.slice(0, 2).toUpperCase()}</span>
              <span><strong>{person.name}</strong><br /><small className="muted">{person.status} · {person.label}</small></span>
            </article>
          )) : (
            <article className="member">
              <span className="avatar">YOU</span>
              <span><strong>You</strong><br /><small className="muted">connecting presence…</small></span>
            </article>
          )}
        </div>
      </section>
      <section className="card">
        <p className="eyebrow">How sync works</p>
        <h2>Calm, not chatty</h2>
        <p className="muted">Start, pause, resume and finish events are broadcast once and persisted. The app reconstructs remaining time from timestamps after a refresh instead of writing every second.</p>
      </section>
    </div>
  );
}
