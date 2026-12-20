"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getSafeRedirectPath } from "@/lib/safe-redirect";

type AuthMode = "signin" | "signup" | "forgot";
type Feedback = { text: string; tone: "error" | "success" } | null;

type AuthFormProps = {
  initialError?: string;
  nextPath?: string;
};

export function AuthForm({ initialError, nextPath }: AuthFormProps) {
  const router = useRouter();
  const destination = getSafeRedirectPath(nextPath ?? null);
  const returningToInvite = destination.startsWith("/invite/");
  const [mode, setMode] = useState<AuthMode>("signin");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(
    initialError ? { text: initialError, tone: "error" } : null,
  );

  function changeMode(nextMode: AuthMode) {
    if (busy) return;
    setMode(nextMode);
    setFeedback(null);
  }

  async function submit(formData: FormData) {
    setBusy(true);
    setFeedback(null);

    const email = String(formData.get("email") ?? "");
    const supabase = createClient();

    if (mode === "forgot") {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/update-password`,
      });
      setBusy(false);

      if (error) {
        setFeedback({ text: error.message, tone: "error" });
        return;
      }

      setFeedback({
        text: "If an account exists for that email, a reset link is on its way.",
        tone: "success",
      });
      return;
    }

    const password = String(formData.get("password") ?? "");
    const displayName = String(formData.get("name") ?? "");
    const result =
      mode === "signup"
        ? await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { display_name: displayName },
              emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
            },
          })
        : await supabase.auth.signInWithPassword({ email, password });

    setBusy(false);
    if (result.error) {
      setFeedback({ text: result.error.message, tone: "error" });
      return;
    }

    if (mode === "signup" && !result.data.session) {
      setFeedback({
        text: "Check your inbox to confirm your email, then come back to sign in.",
        tone: "success",
      });
      return;
    }

    router.push(destination);
    router.refresh();
  }

  const isForgot = mode === "forgot";
  const title =
    mode === "signin"
      ? "Come back to your circle"
      : mode === "signup"
        ? "Make your cozy corner"
        : "Find your way back";

  return (
    <div className="auth-card">
      <Link className="auth-home-link" href="/">
        <span aria-hidden="true">←</span> Back to FocusPair
      </Link>
      <p className="eyebrow">Welcome to FocusPair</p>
      <h1>{title}</h1>
      <p className="muted">
        {isForgot
          ? "Enter your email and we’ll send you a secure password-reset link."
          : "Private by default. Shared only with people you invite."}
      </p>
      {returningToInvite && !isForgot && (
        <p className="auth-return-note">
          <span aria-hidden="true">✉</span> Sign in or create an account, then we’ll
          bring you back to your friend’s invitation.
        </p>
      )}

      {isForgot ? (
        <button
          className="auth-back-button"
          type="button"
          onClick={() => changeMode("signin")}
          disabled={busy}
        >
          ← Back to sign in
        </button>
      ) : (
        <div className="auth-tabs" aria-label="Authentication mode">
          <button
            className={mode === "signin" ? "active" : ""}
            type="button"
            onClick={() => changeMode("signin")}
            disabled={busy}
            aria-pressed={mode === "signin"}
          >
            Sign in
          </button>
          <button
            className={mode === "signup" ? "active" : ""}
            type="button"
            onClick={() => changeMode("signup")}
            disabled={busy}
            aria-pressed={mode === "signup"}
          >
            Sign up
          </button>
        </div>
      )}

      <form action={submit} className="form-grid">
        {mode === "signup" && (
          <div className="field">
            <label htmlFor="name">DISPLAY NAME</label>
            <input
              id="name"
              name="name"
              required
              autoComplete="name"
              placeholder="Ananya"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="email">EMAIL</label>
          <input id="email" name="email" type="email" required autoComplete="email" />
        </div>

        {!isForgot && (
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="password">PASSWORD</label>
              {mode === "signin" && (
                <button
                  className="auth-text-button"
                  type="button"
                  onClick={() => changeMode("forgot")}
                  disabled={busy}
                >
                  Forgot password?
                </button>
              )}
            </div>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </div>
        )}

        {feedback && (
          <p className={feedback.tone} role="status" aria-live="polite">
            {feedback.text}
          </p>
        )}

        <button className="btn btn-primary" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "signin"
              ? "Enter my circle"
              : mode === "signup"
                ? "Create my account"
                : "Send reset link"}
        </button>
      </form>
    </div>
  );
}
