"use client";

import { useEffect, useState } from "react";
import {
  buildInvitePath,
  getInviteLinkState,
  type InviteLinkMetadata,
} from "@/lib/invite-links";
import { createClient } from "@/lib/supabase/client";
import { useCircle } from "./circle-provider";

type Feedback = { tone: "error" | "success"; text: string } | null;
type InviteLink = { url: string; expiresAt: string };
type InviteRpcRow = { invite_token: string; invite_expires_at: string };
type InviteMetadataRpcRow = {
  invite_expires_at: string;
  max_uses: number;
  use_count: number;
  revoked_at: string | null;
};

function formatExpiry(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

async function copyText(value: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }

  const input = document.createElement("textarea");
  input.value = value;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  input.remove();
}

export function CirclesManager() {
  const { circles, circle } = useCircle();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busyAction, setBusyAction] = useState("");
  const [inviteLinks, setInviteLinks] = useState<Record<string, InviteLink>>({});
  const [inviteMetadata, setInviteMetadata] = useState<Record<string, InviteLinkMetadata>>({});

  useEffect(() => {
    let cancelled = false;
    const ownerCircles = circles.filter((item) => item.role === "owner");

    void Promise.all(
      ownerCircles.map(async (item) => {
        const { data } = await createClient().rpc("get_circle_invite_link_metadata", {
          target_circle: item.id,
        });
        const row = (Array.isArray(data) ? data[0] : data) as InviteMetadataRpcRow | null;
        return row
          ? ([
              item.id,
              {
                expiresAt: row.invite_expires_at,
                maxUses: row.max_uses,
                useCount: row.use_count,
                revokedAt: row.revoked_at,
              },
            ] as const)
          : null;
      }),
    ).then((rows) => {
      if (cancelled) return;
      setInviteMetadata(
        Object.fromEntries(rows.filter((row): row is NonNullable<typeof row> => row !== null)),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [circles]);

  async function create(form: FormData) {
    setBusyAction("create");
    setFeedback(null);
    const { data, error } = await createClient().rpc("create_circle", {
      circle_name: String(form.get("name")),
    });
    setBusyAction("");
    if (error) {
      setFeedback({ tone: "error", text: error.message });
      return;
    }
    setFeedback({
      tone: "success",
      text: `Circle created with invite code ${data}. Refreshing…`,
    });
    window.setTimeout(() => location.reload(), 700);
  }

  async function join(form: FormData) {
    setBusyAction("join");
    setFeedback(null);
    const { error } = await createClient().rpc("join_circle", {
      code: String(form.get("code")).trim().toUpperCase(),
    });
    setBusyAction("");
    if (error) {
      setFeedback({ tone: "error", text: error.message });
      return;
    }
    setFeedback({ tone: "success", text: "Welcome to the circle! Refreshing…" });
    window.setTimeout(() => location.reload(), 700);
  }

  async function generateInvite(circleId: string, circleName: string) {
    setBusyAction(`generate:${circleId}`);
    setFeedback(null);
    const { data, error } = await createClient().rpc("create_circle_invite_link", {
      target_circle: circleId,
    });
    setBusyAction("");

    const row = (Array.isArray(data) ? data[0] : data) as InviteRpcRow | null;
    const path = row ? buildInvitePath(row.invite_token) : null;
    if (error || !row || !path) {
      setFeedback({
        tone: "error",
        text: error?.message ?? "Could not create an invite link. Please try again.",
      });
      return;
    }

    const url = new URL(path, window.location.origin).toString();
    setInviteLinks((current) => ({
      ...current,
      [circleId]: { url, expiresAt: row.invite_expires_at },
    }));
    setInviteMetadata((current) => ({
      ...current,
      [circleId]: {
        expiresAt: row.invite_expires_at,
        maxUses: 20,
        useCount: 0,
        revokedAt: null,
      },
    }));
    setFeedback({
      tone: "success",
      text: `A fresh seven-day link for ${circleName} is ready. Older links for this circle are disabled.`,
    });
  }

  async function copyInvite(circleId: string) {
    const invite = inviteLinks[circleId];
    if (!invite) return;
    try {
      await copyText(invite.url);
      setFeedback({ tone: "success", text: "Invite link copied. Send it to someone you trust!" });
    } catch {
      setFeedback({ tone: "error", text: "Copy failed. Select the link and copy it manually." });
    }
  }

  async function shareInvite(circleId: string, circleName: string) {
    const invite = inviteLinks[circleId];
    if (!invite) return;
    if (!navigator.share) {
      await copyInvite(circleId);
      return;
    }

    try {
      await navigator.share({
        title: `Join ${circleName} on FocusPair`,
        text: `Come study and grow with me in ${circleName}.`,
        url: invite.url,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback({ tone: "error", text: "Sharing did not open. Try copying the link instead." });
    }
  }

  async function disableInvites(circleId: string) {
    setBusyAction(`disable:${circleId}`);
    setFeedback(null);
    const { error } = await createClient().rpc("revoke_circle_invite_links", {
      target_circle: circleId,
    });
    setBusyAction("");
    if (error) {
      setFeedback({ tone: "error", text: error.message });
      return;
    }
    setInviteLinks((current) => {
      const next = { ...current };
      delete next[circleId];
      return next;
    });
    setInviteMetadata((current) => {
      const existing = current[circleId];
      return existing
        ? { ...current, [circleId]: { ...existing, revokedAt: new Date().toISOString() } }
        : current;
    });
    setFeedback({ tone: "success", text: "Active invite links for this circle are now disabled." });
  }

  return (
    <div className="stack">
      <div className="page-title">
        <p className="eyebrow">Your people</p>
        <h1>Study circles</h1>
        <p className="muted">Private rooms for two or more friends. Only members can see circle data.</p>
      </div>

      <div className="page-grid">
        <section className="card circles-list-card">
          <p className="eyebrow">Your circles</p>
          <h2>Choose your cozy corner</h2>
          {circles.length ? (
            <div className="circle-list">
              {circles.map((item) => {
                const invite = inviteLinks[item.id];
                const isOwner = item.role === "owner";
                const metadata = inviteMetadata[item.id];
                const metadataState = metadata ? getInviteLinkState(metadata) : null;
                return (
                  <article className="circle-entry" key={item.id}>
                    <div className="circle-entry-head">
                      <div>
                        <strong>{item.name}</strong>
                        <div className="tiny muted">
                          {item.role} · invite code <code>{item.invite_code}</code>
                        </div>
                      </div>
                      {circle?.id === item.id && <span className="chip">active</span>}
                    </div>

                    {isOwner && (
                      <div className="circle-share-panel">
                        <div className="circle-share-copy">
                          <span className="circle-share-icon" aria-hidden="true">✉</span>
                          <div>
                            <strong>Invite friends by link</strong>
                            <p>Private for 7 days · up to 20 new members</p>
                          </div>
                        </div>

                        {invite ? (
                          <div className="invite-link-ready">
                            <label htmlFor={`invite-link-${item.id}`}>SHAREABLE LINK</label>
                            <input
                              id={`invite-link-${item.id}`}
                              value={invite.url}
                              readOnly
                              onFocus={(event) => event.currentTarget.select()}
                            />
                            <p className="tiny muted">Expires {formatExpiry(invite.expiresAt)}. Creating another link disables this one.</p>
                            <div className="circle-share-actions">
                              <button className="btn btn-primary" type="button" onClick={() => copyInvite(item.id)}>
                                Copy link
                              </button>
                              <button className="btn btn-soft" type="button" onClick={() => shareInvite(item.id, item.name)}>
                                Share
                              </button>
                              <button
                                className="btn btn-ghost"
                                type="button"
                                onClick={() => disableInvites(item.id)}
                                disabled={busyAction === `disable:${item.id}`}
                              >
                                {busyAction === `disable:${item.id}` ? "Disabling…" : "Disable"}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div>
                            {metadata && (
                              <div className={`invite-metadata-note ${metadataState ?? ""}`}>
                                <strong>
                                  {metadataState === "active"
                                    ? "A shared link is active"
                                    : metadataState === "exhausted"
                                      ? "The last link reached its limit"
                                      : metadataState === "expired"
                                        ? "The last link expired"
                                        : "The last link is disabled"}
                                </strong>
                                <span>
                                  {metadata.useCount}/{metadata.maxUses} new members
                                  {metadataState === "active" && ` · expires ${formatExpiry(metadata.expiresAt)}`}
                                </span>
                                {metadataState === "active" && (
                                  <p>Create a fresh link to copy it again; the current one will be disabled.</p>
                                )}
                              </div>
                            )}
                            <div className="circle-share-actions">
                              <button
                                className="btn btn-soft"
                                type="button"
                                onClick={() => generateInvite(item.id, item.name)}
                                disabled={Boolean(busyAction)}
                              >
                                {busyAction === `generate:${item.id}`
                                  ? "Sealing your note…"
                                  : metadataState === "active"
                                    ? "Create fresh link"
                                    : "Create invite link"}
                              </button>
                              {metadataState === "active" && (
                                <button
                                  className="btn btn-ghost"
                                  type="button"
                                  onClick={() => disableInvites(item.id)}
                                  disabled={Boolean(busyAction)}
                                >
                                  Disable active link
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty">No circles yet. Create one or join a friend.</div>
          )}
        </section>

        <div className="stack">
          <form className="card form-grid" action={create}>
            <div>
              <p className="eyebrow">Start fresh</p>
              <h2>Create a circle</h2>
            </div>
            <div className="field">
              <label htmlFor="circle-name">CIRCLE NAME</label>
              <input id="circle-name" name="name" required placeholder="DSA dream team" maxLength={60} />
            </div>
            <button className="btn btn-primary" disabled={Boolean(busyAction)}>
              {busyAction === "create" ? "Creating…" : "Create private circle"}
            </button>
          </form>

          <form className="card form-grid" action={join}>
            <div>
              <p className="eyebrow">Join friends</p>
              <h2>Use an invite code</h2>
            </div>
            <div className="field">
              <label htmlFor="invite-code">6-CHARACTER CODE</label>
              <input id="invite-code" name="code" required placeholder="A3K9PZ" minLength={6} maxLength={8} />
            </div>
            <button className="btn btn-soft" disabled={Boolean(busyAction)}>
              {busyAction === "join" ? "Joining…" : "Join this circle"}
            </button>
          </form>
        </div>
      </div>

      {feedback && (
        <p className={feedback.tone} role="status" aria-live="polite">{feedback.text}</p>
      )}
    </div>
  );
}
