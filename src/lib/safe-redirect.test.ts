import { describe, expect, it } from "vitest";
import { getSafeRedirectPath } from "./safe-redirect";

describe("getSafeRedirectPath", () => {
  it("keeps local application paths", () => {
    expect(getSafeRedirectPath("/update-password?from=email")).toBe(
      "/update-password?from=email",
    );
    expect(getSafeRedirectPath(`/invite/${"ab".repeat(32)}`)).toBe(
      `/invite/${"ab".repeat(32)}`,
    );
  });

  it.each(["https://example.com", "//example.com", "/\\example.com"])(
    "rejects external destination %s",
    (destination) => {
      expect(getSafeRedirectPath(destination)).toBe("/app");
    },
  );

  it("uses a custom fallback when the value is missing", () => {
    expect(getSafeRedirectPath(null, "/login")).toBe("/login");
  });
});
