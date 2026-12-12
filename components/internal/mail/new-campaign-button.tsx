"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "@/components/internal/icons";
import { createCampaign as createAction } from "@/app/internal/(dashboard)/mail/actions";
import { guarded } from "@/components/internal/guarded";
import { Select } from "@/components/internal/select";
import { buttonClass, inputClass } from "@/components/internal/ui";
import { MailDialog, labelClass } from "@/components/internal/mail/dialog";
import {
  TagMultiSelect,
  type TagOption,
} from "@/components/internal/mail/tag-picker";
import { MAIL_STARTERS } from "@/lib/internal/mail/schema";

const createCampaign = guarded(createAction);

function NewCampaignForm({
  tags,
  close,
}: {
  tags: TagOption[];
  close: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [starter, setStarter] = useState(MAIL_STARTERS[0].key);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [saving, startSaving] = useTransition();

  const submit = () => {
    if (saving || !name.trim()) return;
    setError("");
    startSaving(async () => {
      const result = await createCampaign({
        name,
        starter,
        tags: picked,
        excludeTags: [],
      });
      if (!result.ok) return setError(result.message);
      close();
      router.push(`/mail/campaigns/${result.id}`);
    });
  };

  return (
    <MailDialog
      open
      onOpenChange={(next) => !next && close()}
      title="New campaign"
      description="Write one email and send it to everyone with the tags you pick."
      footer={
        <>
          <button
            type="button"
            className={buttonClass("ghost")}
            onClick={close}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !name.trim()}
            className={buttonClass("accent")}
          >
            {saving ? "Making…" : "Make campaign"}
          </button>
        </>
      }
    >
      <div>
        <label htmlFor="campaign-name" className={labelClass}>
          Name
        </label>
        <input
          id="campaign-name"
          className={inputClass()}
          value={name}
          maxLength={120}
          autoFocus
          placeholder="Buildathon invite, past participants"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
        />
        <p className="mt-1 text-[12px] text-[var(--i-muted)]">
          Only for you. People don&apos;t see it.
        </p>
      </div>
      <div>
        <label htmlFor="campaign-start" className={labelClass}>
          Start from
        </label>
        <Select
          id="campaign-start"
          value={starter}
          onChange={setStarter}
          options={MAIL_STARTERS.map((item) => ({
            value: item.key,
            label: item.label,
            group: item.group,
          }))}
        />
        <p className="mt-1 text-[12px] text-[var(--i-muted)]">
          You can change every word afterwards.
        </p>
      </div>
      <div>
        <label htmlFor="campaign-tags" className={labelClass}>
          Send to people tagged
        </label>
        <TagMultiSelect
          id="campaign-tags"
          value={picked}
          onChange={setPicked}
          options={tags}
          placeholder="Pick one or more tags"
        />
        <p className="mt-1 text-[12px] text-[var(--i-muted)]">
          Anyone with any of these tags. Nobody gets it twice, even if they have
          several.
        </p>
      </div>
      {error ? (
        <p
          role="alert"
          className="text-[12.5px] text-rose-700 dark:text-rose-300"
        >
          {error}
        </p>
      ) : null}
    </MailDialog>
  );
}

export function NewCampaignButton({
  tags,
  label = "New campaign",
}: {
  tags: TagOption[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={buttonClass("accent")}
        onClick={() => setOpen(true)}
      >
        <Plus size={14} /> {label}
      </button>
      {/* Mounted only while open, so every opening starts fresh. */}
      {open ? (
        <NewCampaignForm tags={tags} close={() => setOpen(false)} />
      ) : null}
    </>
  );
}
