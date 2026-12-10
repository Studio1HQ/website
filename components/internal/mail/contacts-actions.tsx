"use client";

import { useState } from "react";
import { Tag, UploadSimple, Users } from "@/components/internal/icons";
import { buttonClass } from "@/components/internal/ui";
import {
  ImportDialog,
  SourceDialog,
} from "@/components/internal/mail/import-dialog";
import { ManageTagsDialog } from "@/components/internal/mail/manage-tags";
import type { TagOption } from "@/components/internal/mail/tag-picker";

/** The People page's header buttons and the dialogs they open. */
export function ContactsActions({ tags }: { tags: TagOption[] }) {
  const [open, setOpen] = useState<"import" | "source" | "tags" | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <button
        type="button"
        className={buttonClass("secondary")}
        onClick={() => setOpen("tags")}
      >
        <Tag size={14} /> Manage tags
      </button>
      <button
        type="button"
        className={buttonClass("secondary")}
        onClick={() => setOpen("source")}
      >
        <Users size={14} /> Add from dashboard
      </button>
      <button
        type="button"
        className={buttonClass("accent")}
        onClick={() => setOpen("import")}
      >
        <UploadSimple size={14} /> Import CSV
      </button>
      {open === "import" ? <ImportDialog tags={tags} onClose={close} /> : null}
      {open === "source" ? <SourceDialog onClose={close} /> : null}
      {open === "tags" ? (
        <ManageTagsDialog tags={tags} onClose={close} />
      ) : null}
    </>
  );
}
