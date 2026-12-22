"use client";

import { useId, useState } from "react";
import type { InvoiceDetail } from "@/contracts/invoice";
import type { Proposal } from "@/domain/types";
import { Button } from "@/features/ui/button";
import { ErrorNote } from "@/features/ui/notice";
import { Time } from "@/features/ui/time";
import { Section } from "./section";
import { useSupplierMessage } from "./use-invoice";

export function SentMessages({ messages }: { messages: InvoiceDetail["messages"] }) {
  return (
    <Section title="Messages to the supplier">
      <ul className="grid gap-4">
        {messages.map(({ id, recipient, subject, body, approvedBy, sentAt }) => (
          <li key={id}>
            <p className="font-semibold">{subject}</p>
            <p className="text-sm text-soft">
              To {recipient}, approved by {approvedBy}, <Time at={sentAt} withDate />. Stored in this demo, not sent.
            </p>
            <p className="mt-2 whitespace-pre-line">{body}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** The agent's draft. It goes nowhere until a person approves it, and they may change every word. */
export function MessageDraft({ invoiceId, recipient, draft }: { invoiceId: string; recipient: string; draft: NonNullable<Proposal["supplierMessage"]> }) {
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const message = useSupplierMessage(invoiceId);
  const id = useId();
  return (
    <Section title="Message to the supplier" aside={<span className="text-sm text-soft">Drafted by the agent</span>}>
      <form
        className="mt-3 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          message.mutate({ subject, body });
        }}
      >
        <p className="text-soft">
          To <span className="font-medium text-ink">{recipient}</span>, the address on file.
        </p>
        <div>
          <label htmlFor={`${id}-subject`} className="font-medium">
            Subject
          </label>
          <input id={`${id}-subject`} value={subject} required maxLength={150} onChange={(event) => setSubject(event.target.value)} className="field mt-1" />
        </div>
        <div>
          <label htmlFor={`${id}-body`} className="font-medium">
            Message
          </label>
          <textarea id={`${id}-body`} value={body} required maxLength={2000} rows={8} onChange={(event) => setBody(event.target.value)} className="field mt-1 field-sizing-content resize-y" />
        </div>
        {message.isError && <ErrorNote>{message.error.message}</ErrorNote>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button look="secondary" type="submit" disabled={message.isPending || !subject.trim() || !body.trim()}>
            {message.isPending ? "Saving…" : "Approve message"}
          </Button>
          <p className="text-sm text-soft">This demo stores it. Nothing is sent.</p>
        </div>
      </form>
    </Section>
  );
}
