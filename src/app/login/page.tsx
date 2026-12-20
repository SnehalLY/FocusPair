import { AuthForm } from "@/components/auth-form";
import { SetupRequired } from "@/components/setup-required";
import { hasSupabaseEnv } from "@/lib/env";
import { getSafeRedirectPath } from "@/lib/safe-redirect";

type LoginPageProps = {
  searchParams: Promise<{
    recovery?: string | string[];
    next?: string | string[];
  }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (!hasSupabaseEnv()) return <SetupRequired />;

  const params = await searchParams;
  const recovery = Array.isArray(params.recovery) ? params.recovery[0] : params.recovery;
  const requestedNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = getSafeRedirectPath(requestedNext ?? null);
  const initialError =
    recovery === "invalid"
      ? "This sign-in or reset link is invalid or expired. Please request a new one."
      : undefined;

  return (
    <main className="auth-wrap">
      <section className="auth-art" aria-label="FocusPair welcome">
        <p className="eyebrow">Your cozy corner</p>
        <h1>
          Show up.
          <br />
          Cheer each other on.
          <br />
          Keep the memory.
        </h1>
        <p className="muted">A private space for the people you trust.</p>
      </section>
      <section className="auth-card-wrap">
        <AuthForm initialError={initialError} nextPath={nextPath} />
      </section>
    </main>
  );
}
