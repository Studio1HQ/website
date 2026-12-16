"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteCampaign as deleteAction,
  previewAudience as previewAction,
  saveCampaign as saveAction,
  sendCampaignTest as testAction,
  type AudienceResult,
} from "@/app/internal/(dashboard)/mail/actions";
import { guarded } from "@/components/internal/guarded";
import { Select } from "@/components/internal/select";
import { useToast } from "@/components/internal/toast";
import {
  buttonClass,
  inputClass,
  textareaClass,
} from "@/components/internal/ui";
import {
  MailDialog,
  ProgressBar,
  labelClass,
  num,
} from "@/components/internal/mail/dialog";
import {
  sendFraction,
  useCampaignSend,
} from "@/components/internal/mail/send-loop";
import {
  TagMultiSelect,
  type TagOption,
} from "@/components/internal/mail/tag-picker";
import { fillTemplate, renderEmail } from "@/lib/internal/email-templates";
import {
  MAIL_STREAMS,
  starterFor,
  type MailCampaign,
  type MailStreamKey,
} from "@/lib/internal/mail/schema";

const saveCampaign = guarded(saveAction);
const deleteCampaign = guarded(deleteAction);
const previewAudience = guarded(previewAction);
const sendCampaignTest = guarded(testAction);

type Audience = Extract<AudienceResult, { ok: true }>;

/** "Goes to 1,234 people · 56 already got this · 3 unsubscribed", or only who's left out. */
function audienceLine(audience: Audience, withCount = true) {
  const parts = [
    withCount
      ? `Goes to ${num(audience.toSend)} ${audience.toSend === 1 ? "person" : "people"}`
      : "",
    audience.already ? `${num(audience.already)} already got this` : "",
    audience.duplicate
      ? `${num(audience.duplicate)} already got this invite from another send`
      : "",
    audience.unsubscribed ? `${num(audience.unsubscribed)} unsubscribed` : "",
    audience.blocked
      ? `${num(audience.blocked)} bounced or complained before`
      : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

/** The browser's local time, as a datetime-local value, minutes ahead. */
function localInput(minutesAhead: number) {
  const at = new Date(Date.now() + minutesAhead * 60_000);
  at.setMinutes(at.getMinutes() - at.getTimezoneOffset());
  return at.toISOString().slice(0, 16);
}

/** True when the time isn't between a minute and 29 days from now. */
function timeProblem(when: string) {
  const at = new Date(when).getTime();
  return (
    Number.isNaN(at) ||
    at < Date.now() + 60_000 ||
    at > Date.now() + 29 * 86_400_000
  );
}

function SendDialog({
  campaign,
  audience,
  onClose,
}: {
  campaign: MailCampaign;
  audience: Audience;
  onClose: () => void;
}) {
  const { state, run } = useCampaignSend(campaign.id);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(() => localInput(60 * 24));
  const started =
    state.running || state.done || state.sent > 0 || state.remaining !== null;
  const at = later && when ? new Date(when) : null;
  const badTime = later && timeProblem(when);
  const people = `${num(audience.toSend)} ${audience.toSend === 1 ? "person" : "people"}`;

  return (
    <MailDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={started ? "Sending…" : "Send this campaign"}
      description="Check who it goes to, then send now or schedule it."
      locked={state.running}
      footer={
        started ? (
          state.error ? (
            <>
              <button
                type="button"
                className={buttonClass("ghost")}
                onClick={onClose}
              >
                Close
              </button>
              <button
                type="button"
                className={buttonClass("accent")}
                onClick={() => run()}
              >
                Continue
              </button>
            </>
          ) : state.done ? (
            <button
              type="button"
              className={buttonClass("accent")}
              onClick={onClose}
            >
              Done
            </button>
          ) : null
        ) : (
          <>
            <button
              type="button"
              className={buttonClass("ghost")}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={audience.toSend === 0 || badTime}
              className={buttonClass("accent")}
              onClick={() => run(later && at ? at.toISOString() : undefined)}
            >
              {later ? "Schedule" : "Send now"}
            </button>
          </>
        )
      }
    >
      {started ? (
        <div className="space-y-3">
          <ProgressBar value={sendFraction(state)} label="Emails sent" />
          <p className="text-[13px] text-[var(--i-ink-2)]">
            {state.done
              ? `Done. ${num(state.sent)} sent${state.skipped ? `, ${num(state.skipped)} left out` : ""}.`
              : `${num(state.sent)} sent${state.remaining !== null ? ` of ${num(state.sent + state.remaining)}` : ""}. Keep this page open.`}
          </p>
          {state.error ? (
            <p
              role="alert"
              className="text-[12.5px] text-rose-700 dark:text-rose-300"
            >
              {state.error} Nobody is sent the same email twice, so Continue
              picks up where it stopped.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <p className="text-[14px] leading-relaxed">
            This goes to <strong className="font-medium">{people}</strong>.
          </p>
          <p className="text-[12.5px] leading-relaxed text-[var(--i-muted)]">
            {audienceLine(audience, false)
              ? `Left out: ${audienceLine(audience, false)}. `
              : ""}
            Anyone who unsubscribed or bounced is left out, and nobody gets it
            twice. Once it starts, it can&apos;t be edited.
          </p>
          <div className="space-y-2">
            <label className="flex cursor-pointer items-center gap-2.5 text-[13px]">
              <input
                type="checkbox"
                checked={later}
                onChange={(event) => setLater(event.target.checked)}
                className="size-4 accent-[var(--i-accent)]"
              />
              Schedule it for later
            </label>
            {later ? (
              <div>
                <input
                  type="datetime-local"
                  className={inputClass()}
                  value={when}
                  min={localInput(2)}
                  max={localInput(29 * 24 * 60)}
                  onChange={(event) => setWhen(event.target.value)}
                  aria-label="Send at"
                />
                <p className="mt-1 text-[12px] text-[var(--i-muted)]">
                  {badTime
                    ? "Pick a time between a minute and 29 days from now. "
                    : ""}
                  In your browser&apos;s time zone. Keep this page open until it
                  says done.
                </p>
              </div>
            ) : null}
          </div>
        </>
      )}
    </MailDialog>
  );
}

export function CampaignEditor({
  campaign,
  tags,
  sender,
}: {
  campaign: MailCampaign;
  tags: TagOption[];
  /** The signed-in person's first name, for the preview. */
  sender: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(campaign.name);
  const [include, setInclude] = useState(campaign.tags);
  const [exclude, setExclude] = useState(campaign.exclude_tags);
  const [stream, setStream] = useState<MailStreamKey>(campaign.stream);
  const [subject, setSubject] = useState(campaign.subject);
  const [body, setBody] = useState(campaign.body);
  const [reason, setReason] = useState(campaign.reason);
  const [counted, setCounted] = useState<{
    key: string;
    result: AudienceResult;
  } | null>(null);
  const [busy, startBusy] = useTransition();
  const [sending, setSending] = useState<Audience | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const fields = {
    name,
    tags: include,
    excludeTags: exclude,
    stream,
    subject,
    body,
    reason,
  };

  const audienceKey = JSON.stringify([include, exclude]);
  useEffect(() => {
    if (include.length === 0) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await previewAudience(campaign.id, include, exclude);
      if (!stale) setCounted({ key: audienceKey, result });
    }, 400);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [campaign.id, include, exclude, audienceKey]);
  const counting = include.length > 0 && counted?.key !== audienceKey;
  const audience =
    include.length > 0 && counted?.key === audienceKey ? counted.result : null;

  const starter = starterFor(campaign.starter);
  const preview = useMemo(
    () =>
      renderEmail({
        body: fillTemplate(body, {
          first_name: "Priya",
          program: name,
          sender,
        }),
        // As the real send: no program on the index line, the starter's footer if none.
        reason: reason.trim() || starter.reason,
        unsubscribeUrl: "#",
        banner: starter.banner,
        section: starter.section,
        assetBase: "",
      }).html,
    [
      body,
      reason,
      name,
      sender,
      starter.banner,
      starter.section,
      starter.reason,
    ],
  );

  const save = () =>
    startBusy(async () => {
      setError("");
      const result = await saveCampaign(campaign.id, fields);
      if (!result.ok) return setError(result.message);
      toast("success", "Saved");
    });

  const test = () =>
    startBusy(async () => {
      setError("");
      const result = await sendCampaignTest(campaign.id, fields);
      if (!result.ok) return setError(result.message);
      toast("success", `Sent a test to ${result.to}`);
    });

  const send = () =>
    startBusy(async () => {
      setError("");
      const saved = await saveCampaign(campaign.id, fields);
      if (!saved.ok) return setError(saved.message);
      const fresh = await previewAudience(campaign.id, include, exclude);
      if (!fresh.ok) return setError(fresh.message);
      setSending(fresh);
    });

  const remove = () =>
    startBusy(async () => {
      const result = await deleteCampaign(campaign.id);
      if (!result.ok) {
        setDeleting(false);
        return setError(result.message);
      }
      router.push("/mail");
    });

  const ready =
    include.length > 0 && subject.trim() !== "" && body.trim() !== "";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <div>
          <label htmlFor="c-name" className={labelClass}>
            Name (only for you)
          </label>
          <input
            id="c-name"
            className={inputClass()}
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="space-y-3 rounded-xl border border-[var(--i-line)] p-3.5">
          <p className="text-[13px] font-medium">Audience</p>
          <div>
            <label htmlFor="c-include" className={labelClass}>
              Send to people tagged
            </label>
            <TagMultiSelect
              id="c-include"
              value={include}
              onChange={setInclude}
              options={tags}
              placeholder="Pick one or more tags"
            />
          </div>
          <div>
            <label htmlFor="c-exclude" className={labelClass}>
              Leave out people tagged
            </label>
            <TagMultiSelect
              id="c-exclude"
              value={exclude}
              onChange={setExclude}
              options={tags}
              placeholder="Nobody left out"
            />
          </div>
          <p
            aria-live="polite"
            className="min-h-[1.25rem] text-[12.5px] text-[var(--i-muted)]"
          >
            {include.length === 0
              ? "Pick at least one tag to see who it goes to."
              : counting
                ? "Counting…"
                : audience?.ok
                  ? audienceLine(audience)
                  : (audience?.message ?? "")}
          </p>
        </div>

        <div>
          <label htmlFor="c-from" className={labelClass}>
            From
          </label>
          <Select
            id="c-from"
            value={stream}
            onChange={setStream}
            options={(Object.keys(MAIL_STREAMS) as MailStreamKey[]).map(
              (key) => ({
                value: key,
                label: `${MAIL_STREAMS[key].label} · ${MAIL_STREAMS[key].address}`,
              }),
            )}
          />
        </div>
        <div>
          <label htmlFor="c-subject" className={labelClass}>
            Subject
          </label>
          <input
            id="c-subject"
            className={inputClass()}
            value={subject}
            maxLength={200}
            onChange={(event) => setSubject(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="c-body" className={labelClass}>
            Email
          </label>
          <textarea
            id="c-body"
            className={textareaClass}
            rows={16}
            value={body}
            maxLength={10_000}
            onChange={(event) => setBody(event.target.value)}
          />
          <p className="mt-1 text-[12px] leading-relaxed text-[var(--i-muted)]">
            {"{first_name}"} and {"{sender}"} are filled in for each person.
            [label](https://…) makes a link, [[label]](https://…) on a line of
            its own makes a button, and lines starting with &quot;- &quot; make
            a list.
          </p>
        </div>
        <div>
          <label htmlFor="c-reason" className={labelClass}>
            Footer line
          </label>
          <input
            id="c-reason"
            className={inputClass()}
            value={reason}
            maxLength={300}
            onChange={(event) => setReason(event.target.value)}
          />
          <p className="mt-1 text-[12px] text-[var(--i-muted)]">
            Says why they got it. The unsubscribe link is added for you.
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || !name.trim()}
            className={buttonClass("secondary")}
            onClick={save}
          >
            Save
          </button>
          <button
            type="button"
            disabled={busy || !subject.trim() || !body.trim()}
            className={buttonClass("secondary")}
            onClick={test}
          >
            Send a test to me
          </button>
          <button
            type="button"
            disabled={busy || !ready}
            className={buttonClass("accent")}
            onClick={send}
          >
            Send…
          </button>
          <button
            type="button"
            disabled={busy}
            className={`${buttonClass("danger")} ml-auto`}
            onClick={() => setDeleting(true)}
          >
            Delete draft
          </button>
        </div>
      </div>

      <div className="min-w-0">
        <p className="mb-2 text-[12px] text-[var(--i-muted)]">
          Preview, as Priya would see it
        </p>
        <iframe
          title="Email preview"
          srcDoc={preview}
          sandbox=""
          className="h-[640px] w-full rounded-xl border border-[var(--i-line)] bg-[#f4efe7] lg:sticky lg:top-20 lg:h-[calc(100dvh-8rem)]"
        />
      </div>

      {sending ? (
        <SendDialog
          campaign={{ ...campaign, name }}
          audience={sending}
          onClose={() => setSending(null)}
        />
      ) : null}
      <MailDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this draft?"
        width={420}
        footer={
          <>
            <button
              type="button"
              className={buttonClass("ghost")}
              onClick={() => setDeleting(false)}
            >
              Keep it
            </button>
            <button
              type="button"
              disabled={busy}
              className={buttonClass("danger")}
              onClick={remove}
            >
              Delete draft
            </button>
          </>
        }
      >
        <p className="text-[13.5px] leading-relaxed text-[var(--i-ink-2)]">
          &quot;{campaign.name}&quot; and its text are removed for good. Nobody
          has been emailed.
        </p>
      </MailDialog>
    </div>
  );
}
