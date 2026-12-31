import { describe, expect, it } from "vitest";
import {
  DX_AUDIT,
  DX_AUDIT_PRICE_FAQ,
  dxAuditFacts,
  dxAuditOffer,
} from "./pricing";

describe("the DX audit's published price", () => {
  it("shows the turnaround, then each part of the payment split", () => {
    expect(dxAuditFacts()).toEqual([
      { value: "2 weeks", label: "turnaround" },
      { value: "50%", label: "upfront" },
      { value: "50%", label: "on delivery" },
    ]);
  });

  it("keeps every word of the payment terms", () => {
    const [, ...payment] = dxAuditFacts();
    expect(
      payment.map((part) => `${part.value} ${part.label}`).join(", "),
    ).toBe(DX_AUDIT.payment);
  });

  it("writes the same price in words, in numbers and in the offer", () => {
    expect(DX_AUDIT.price).toBe(
      `$${DX_AUDIT.priceUsd.toLocaleString("en-US")}`,
    );
    expect(dxAuditOffer().price).toBe(String(DX_AUDIT.priceUsd));
    expect(DX_AUDIT_PRICE_FAQ.answer).toContain(DX_AUDIT.price);
    expect(DX_AUDIT_PRICE_FAQ.answer).toContain(DX_AUDIT.turnaround);
  });
});
