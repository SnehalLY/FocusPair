import type { Metadata } from "next";
import { CircleInvite } from "@/components/circle-invite";
import { SetupRequired } from "@/components/setup-required";
import { hasSupabaseEnv } from "@/lib/env";
import { isInviteToken, normalizeInviteToken } from "@/lib/invite-links";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Circle invitation · FocusPair",
  description: "A private invitation to study and grow together on FocusPair.",
  robots: { index: false, follow: false },
};

type InvitePageProps = {
  params: Promise<{ token: string }>;
};

type PreviewRow = {
  circle_name: string;
  invite_expires_at: string;
};

export default async function InvitePage({ params }: InvitePageProps) {
  if (!hasSupabaseEnv()) return <SetupRequired />;

  const { token: rawToken } = await params;
  const token = normalizeInviteToken(rawToken);
  const supabase = await createClient();
  const [{ data: authData }, previewResult] = await Promise.all([
    supabase.auth.getUser(),
    isInviteToken(token)
      ? supabase.rpc("preview_circle_invite", { invite_token: token }).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const row = previewResult.data as PreviewRow | null;

  return (
    <CircleInvite
      token={token}
      signedIn={Boolean(authData.user)}
      preview={
        row
          ? { circleName: row.circle_name, expiresAt: row.invite_expires_at }
          : null
      }
    />
  );
}
