export const INVITE_TOKEN_LENGTH = 64;

const inviteTokenPattern = /^[0-9a-f]{64}$/;

export type InviteLinkMetadata = {
  expiresAt: string;
  maxUses: number;
  useCount: number;
  revokedAt: string | null;
};

export type InviteLinkState = "active" | "exhausted" | "expired" | "revoked";

export function normalizeInviteToken(value: string) {
  return value.trim().toLowerCase();
}
export function isInviteToken(value: string) {
  return inviteTokenPattern.test(normalizeInviteToken(value));
}

export function buildInvitePath(value: string) {
  const token = normalizeInviteToken(value);
  return inviteTokenPattern.test(token) ? `/invite/${token}` : null;
}

export function getInviteLinkState(
  metadata: InviteLinkMetadata,
  now = Date.now(),
): InviteLinkState {
  if (metadata.revokedAt) return "revoked";
  if (new Date(metadata.expiresAt).getTime() <= now) return "expired";
  if (metadata.useCount >= metadata.maxUses) return "exhausted";
  return "active";
}
