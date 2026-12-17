import { describe, expect, it } from "vitest";
import { invalidMessage } from "@/components/paper/paper-form";

describe("invalidMessage", () => {
  it("says nothing when the form is fine", () => {
    expect(invalidMessage({})).toBe("");
    expect(invalidMessage({ name: undefined })).toBe("");
  });

  it("names the boxes when only a tick is missing", () => {
    expect(invalidMessage({ emailUpdates: "x" })).toBe("Tick the email updates box above to send.");
    expect(invalidMessage({ contactConsent: "x", emailUpdates: "x" })).toBe("Tick both boxes above to send.");
  });

  it("counts the fields otherwise", () => {
    expect(invalidMessage({ name: "x" })).toMatch(/^One field above/);
    expect(invalidMessage({ name: "x", emailUpdates: "x" })).toMatch(/^2 fields above/);
  });
});
