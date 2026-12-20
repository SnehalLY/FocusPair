"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { buildInvitePath } from "@/lib/invite-links";
import { createClient } from "@/lib/supabase/client";

type InvitePreview = {
  circleName: string;
  expiresAt: string;
};

type CircleInviteProps = {
  token: string;
  preview: InvitePreview | null;
  signedIn: boolean;
};

type Feedback = { tone: "error" | "success"; text: string } | null;

function formatExpiry(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}
export function CircleInvite({ token, preview, signedIn }: CircleInviteProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const invitePath = buildInvitePath(token);

  async function joinCircle() {
    if (!invitePath || busy) return;
    setBusy(true);
    setFeedback(null);

    const { data, error } = await createClient().rpc("redeem_circle_invite", {
      invite_token: token,
    });

    if (error || typeof data !== "string") {
      setBusy(false);
      setFeedback({
        tone: "error",
        text: error?.message.includes("Authentication")
          ? "Please sign in again, then reopen this invitation."
          : "This invitation is no longer available. Ask your friend for a fresh link.",
      });
      return;
    }

    localStorage.setItem("focuspair-circle", data);
    setFeedback({ tone: "success", text: "You’re in! Opening your circle…" });
    router.push("/app/circles");
    router.refresh();
  }

  if (!preview || !invitePath) {
    return (
      <main className="invite-page">
        <section className="invite-card invite-card-invalid" aria-labelledby="invite-title">
          <div className="invite-seal" aria-hidden="true">×</div>
          <p className="eyebrow">This note can’t be opened</p>
          <h1 id="invite-title">Invitation unavailable</h1>
          <p className="muted">
            The link may have expired, been disabled, reached its limit, or been copied
            incorrectly. Ask your friend to make a fresh one.
          </p>
          <div className="invite-actions">
            <Link className="btn btn-primary" href="/">Go to FocusPair</Link>
            {signedIn && <Link className="btn btn-soft" href="/app/circles">My circles</Link>}
          </div>
        </section>
      </main>
    );
  }

  const loginHref = `/login?next=${encodeURIComponent(invitePath)}`;

  return (
    <main className="invite-page">
      <section className="invite-card" aria-labelledby="invite-title">
        <div className="invite-note-mark" aria-hidden="true">
          <span>✦</span>
          <i>for you</i>
        </div>
        <div className="invite-seal" aria-hidden="true">♥</div>
        <p className="eyebrow">A FocusPair invitation</p>
        <h1 id="invite-title">You’re invited to <em>{preview.circleName}</em></h1>
        <p className="invite-lede">
          A friend saved you a seat in their private study circle. Join to share goals,
          focus sessions, tiny wins, and good-day memories together.
        </p>

        <div className="invite-details" aria-label="Invitation details">
          <span><b aria-hidden="true">◷</b> Valid until {formatExpiry(preview.expiresAt)}</span>
          <span><b aria-hidden="true">⌂</b> Only circle members can see shared content</span>
        </div>

        {feedback && (
          <p className={feedback.tone} role="status" aria-live="polite">
            {feedback.text}
          </p>
        )}

        <div className="invite-actions">
          {signedIn ? (
            <button className="btn btn-primary" type="button" onClick={joinCircle} disabled={busy}>
              {busy ? "Joining your circle…" : "Join this circle"}
            </button>
          ) : (
            <Link className="btn btn-primary" href={loginHref}>Sign in to join</Link>
          )}
          <Link className="btn btn-ghost" href={signedIn ? "/app/circles" : "/"}>
            Not right now
          </Link>
        </div>
        {!signedIn && (
          <p className="invite-footnote">New here? You can create an account on the next screen.</p>
        )}
      </section>
    </main>
  );
}
