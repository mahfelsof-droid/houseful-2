"use client";

import { useActionState, useEffect, useRef } from "react";
import { SendHorizontal } from "lucide-react";
import { sendMessageAction, type ActionState } from "@/app/actions";
import { Textarea } from "@/components/ui";
import { SubmitButton, FormError } from "./action-form";

export function Composer({ conversationId }: { conversationId: string }) {
  const [state, action] = useActionState<ActionState, FormData>(sendMessageAction.bind(null, conversationId), {});
  const formRef = useRef<HTMLFormElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      taRef.current?.focus();
    }
  }, [state]);
  return (
    <form ref={formRef} action={action} className="mt-3 border-t border-line pt-3">
      <div className="flex items-end gap-2">
        <label htmlFor={`composer-${conversationId}`} className="sr-only">
          Write a message
        </label>
        <Textarea
          ref={taRef}
          id={`composer-${conversationId}`}
          name="body"
          rows={2}
          maxLength={2000}
          required
          placeholder="Write a message…"
          className="min-h-12 flex-1 resize-none"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
        />
        <SubmitButton className="h-12 shrink-0" pendingLabel="Sending">
          <SendHorizontal aria-hidden className="size-4" /> Send
        </SubmitButton>
      </div>
      <p className="mt-1.5 text-xs text-ink-3">Saved to this conversation. Ctrl/⌘ + Enter to send. No e-mail or push is sent in this demo.</p>
      <FormError state={state} />
    </form>
  );
}

export function ScrollToEnd({ targetId, count }: { targetId: string; count: number }) {
  useEffect(() => {
    const el = document.getElementById(targetId);
    if (el) el.scrollTop = el.scrollHeight;
  }, [targetId, count]);
  return null;
}
