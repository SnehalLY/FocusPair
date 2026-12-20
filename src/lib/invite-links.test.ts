import { describe, expect, it } from "vitest";
import {
  buildInvitePath,
  getInviteLinkState,
  INVITE_TOKEN_LENGTH,
  isInviteToken,
  normalizeInviteToken,
} from "./invite-links";

const token = "ab".repeat(INVITE_TOKEN_LENGTH / 2);

describe("circle invite links", () => {
  it("normalizes and builds a local invite path", () => {
    expect(normalizeInviteToken(`  ${token.toUpperCase()}  `)).toBe(token);
    expect(buildInvitePath(token.toUpperCase())).toBe(`/invite/${token}`);
  });

  it.each([
    "",
    "abc123",
    "g".repeat(INVITE_TOKEN_LENGTH),
    `${token}/extra`,
    `https://example.com/${token}`,
  ])("rejects malformed invite token %s", (value) => {
    expect(isInviteToken(value)).toBe(false);
    expect(buildInvitePath(value)).toBeNull();
  });

  it("classifies the final-use boundary deterministically", () => {
    const base = {
      expiresAt: "2030-01-08T00:00:00.000Z",
      maxUses: 20,
      revokedAt: null,
    };
    const now = new Date("2030-01-01T00:00:00.000Z").getTime();

    expect(getInviteLinkState({ ...base, useCount: 19 }, now)).toBe("active");
    expect(getInviteLinkState({ ...base, useCount: 20 }, now)).toBe("exhausted");
    expect(
      getInviteLinkState({ ...base, useCount: 0, expiresAt: "2030-01-01T00:00:00.000Z" }, now),
    ).toBe("expired");
    expect(
      getInviteLinkState({ ...base, useCount: 0, revokedAt: "2029-12-31T00:00:00.000Z" }, now),
    ).toBe("revoked");
  });
});
