"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "@phosphor-icons/react";
import { Subscribe } from "@/components/community/join";
import { cn } from "@/lib/utils";

/**
 * The Studio1 Ambassador waitlist in a popup: whatever is passed as children
 * opens it, and the email form inside saves to the same waitlist as the form
 * on the page.
 */
export function WaitlistDialog({
  children,
  className,
  style,
}: {
  /** The trigger's content. */
  children: ReactNode;
  /** The trigger button's classes. */
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger className={className} style={style}>
        {children}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-[#141414]/55 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[101] w-[calc(100%-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-[18px] bg-white text-[#141414] shadow-[0_40px_90px_-30px_rgba(20,20,20,0.55)] focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="h-1.5 bg-[#f97316]" />
          <div className="px-6 pb-7 pt-6 sm:px-8 sm:pb-8">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-[15px] font-semibold tracking-[-0.02em]">
                <Image
                  src="/assets/site/studio1-logo.svg"
                  alt=""
                  width={24}
                  height={24}
                  className="size-6"
                />
                Studio1
              </span>
              <Dialog.Close
                aria-label="Close"
                className="flex size-8 items-center justify-center rounded-full text-[#141414]/55 transition-colors hover:bg-[#141414]/[0.06] hover:text-[#141414]"
              >
                <X weight="bold" className="size-4" />
              </Dialog.Close>
            </div>
            <Dialog.Title className="mt-6 text-[26px] font-semibold leading-[1.15] tracking-[-0.035em]">
              Join the Studio1 Ambassador waitlist
            </Dialog.Title>
            <Dialog.Description className="mt-2.5 text-[15px] leading-[1.6] text-[#141414]/65">
              Lead developer communities with Studio1&apos;s team and partners
              behind you: internships, first access to our events, certification
              and real industry work.
            </Dialog.Description>
            <div
              className={cn(
                "mt-6",
                "[&_input:-webkit-autofill]:[-webkit-text-fill-color:#141414] [&_input:-webkit-autofill]:[box-shadow:0_0_0_1000px_#fff_inset] [&_input]:rounded-full [&_input]:[color-scheme:light] [&_form>div]:mx-0 [&_form>div]:max-w-none",
              )}
            >
              <Subscribe
                source="ambassador"
                light
                action="Join the waitlist"
                done="You're on the waitlist. We'll email you when it opens."
              />
            </div>
            <p className="mt-4 text-[12.5px] text-[#141414]/45">
              One email when applications open. No spam.
            </p>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
