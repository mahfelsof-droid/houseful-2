"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";
import { buttonClass } from "@/components/ui";
import { cx } from "@/lib/format";
import { Loader2 } from "lucide-react";
import { toast } from "./toaster";

type FormAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  pendingLabel,
  disabled,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "clay" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  pendingLabel?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} aria-busy={pending} className={buttonClass(variant, size, className)}>
      {pending && <Loader2 aria-hidden className="size-4 animate-spin" />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

export function FormError({ state }: { state: ActionState }) {
  if (!state.error) return null;
  return (
    <p role="alert" className="mt-2 rounded-lg bg-danger-50 px-3 py-2 text-sm font-medium text-danger">
      {state.error}
    </p>
  );
}

export function FormSuccess({ state }: { state: ActionState }) {
  if (!state.ok || !state.message) return null;
  return (
    <p role="status" className="mt-2 text-sm font-medium text-pine">
      {state.message}
    </p>
  );
}

/** A form bound to a server action that shows pending + error states. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  showSuccess,
  successToast,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
  successToast?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
    if (state.ok && successToast) toast(successToast);
  }, [state, resetOnSuccess, successToast]);
  return (
    <form ref={ref} action={formAction} className={className} noValidate={false}>
      {children}
      <FormError state={state} />
      {showSuccess && <FormSuccess state={state} />}
    </form>
  );
}

/** One-click action button (e.g. "Withdraw request"). */
export function ActionButton({
  action,
  children,
  variant = "primary",
  size = "md",
  className,
  confirm,
  pendingLabel,
  successToast,
}: {
  successToast?: string;
  action: () => Promise<ActionState>;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "clay" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
  confirm?: string;
  pendingLabel?: string;
}) {
  const [state, formAction] = useActionState(async () => action(), {});
  useEffect(() => {
    if (state.ok && successToast) toast(successToast);
  }, [state, successToast]);
  return (
    <form
      action={formAction}
      className={cx("inline-flex flex-col", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <SubmitButton variant={variant} size={size} pendingLabel={pendingLabel}>
        {children}
      </SubmitButton>
      <FormError state={state} />
    </form>
  );
}
