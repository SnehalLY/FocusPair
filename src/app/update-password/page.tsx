import { SetupRequired } from "@/components/setup-required";
import { UpdatePasswordForm } from "@/components/update-password-form";
import { hasSupabaseEnv } from "@/lib/env";

export default function UpdatePasswordPage() {
  if (!hasSupabaseEnv()) return <SetupRequired />;

  return (
    <main className="auth-wrap">
      <section className="auth-art" aria-label="Password reset encouragement">
        <p className="eyebrow">A fresh little key</p>
        <h1>
          Reset gently.
          <br />
          Keep growing.
        </h1>
        <p className="muted">Your shared memories and progress will be waiting for you.</p>
      </section>
      <section className="auth-card-wrap">
        <UpdatePasswordForm />
      </section>
    </main>
  );
}
