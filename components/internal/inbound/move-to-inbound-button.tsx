"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Tray } from "@/components/internal/icons";
import { moveToInbound as moveToInboundAction } from "@/app/internal/(dashboard)/inbound/actions";
import { guarded } from "@/components/internal/guarded";
import { useToast } from "@/components/internal/toast";
import { buttonClass } from "@/components/internal/ui";

const moveToInbound = guarded(moveToInboundAction);

/**
 * On an Outreach company's page: moves it into Inbound (a booking that
 * matched it by its domain only, say) and opens it there. Two clicks, as
 * it changes where the company is worked on. The page shows it only when
 * the move is allowed; the action checks again.
 */
export function MoveToInboundButton({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const [busy, startTransition] = useTransition();

  const click = () => {
    if (!sure) {
      setSure(true);
      setTimeout(() => setSure(false), 5000);
      return;
    }
    startTransition(async () => {
      const result = await moveToInbound(id);
      if (!result.ok) {
        toast("error", result.message);
        setSure(false);
        return;
      }
      toast("success", result.message ?? `${name} is now in Inbound`);
      router.push(`/inbound/${result.id ?? id}`);
    });
  };

  return (
    <button
      type="button"
      onClick={click}
      disabled={busy}
      title="Move this company to Inbound, where the design agent works on it"
      className={buttonClass("secondary")}
    >
      {busy ? null : <Tray size={14} />}
      {busy ? "Moving…" : sure ? "Click again to move it" : "Move to Inbound"}
    </button>
  );
}
