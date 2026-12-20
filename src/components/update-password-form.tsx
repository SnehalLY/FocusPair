"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Feedback = { text: string; tone: "error" | "success" } | null;

export function UpdatePasswordForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);

  async function submit(formData: FormData) {
    const password = String(formData.get("password") ?? "");
    const confirmation = String(formData.get("password-confirmation") ?? "");

    setFeedback(null);
    if (password !== confirmation) {
      setFeedback({ text: "The passwords do not match yet.", tone: "error" });
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (error) {
      setFeedback({
        text:
          error.message === "Auth session missing!"
            ? "This reset link has expired or was already used. Please request a new one."
            : error.message,
        tone: "error",
      });
      return;
    }

    setFeedback({ text: "Password updated. Opening your circle…", tone: "success" });
    window.setTimeout(() => {
      router.replace("/app");
      router.refresh();
    }, 700);
  }

  return (
    <div className="auth-card">
      <Link className="auth-home-link" href="/login">
        <span aria-hidden="true">←</span> Back to sign in
      </Link>
      <p className="eyebrow">One gentle reset</p>
      <h1>Choose a new password</h1>
      <p className="muted">Use at least eight characters that you don’t use elsewhere.</p>

      <form action={submit} className="form-grid">
        <div className="field">
          <label htmlFor="password">NEW PASSWORD</label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>
        <div className="field">
          <label htmlFor="password-confirmation">CONFIRM NEW PASSWORD</label>
          <input
            id="password-confirmation"
            name="password-confirmation"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>

        {feedback && (
          <p className={feedback.tone} role="status" aria-live="polite">
            {feedback.text}
          </p>
        )}

        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Updating…" : "Save new password"}
        </button>
      </form>
    </div>
  );
}
