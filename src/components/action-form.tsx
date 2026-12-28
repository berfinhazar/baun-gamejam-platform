"use client";

import { startTransition, useActionState, type ReactNode } from "react";

export function ActionForm({ action, label, children, confirm, pendingMessage, id }: {
  action: (state: string, data: FormData) => Promise<string>;
  label: string;
  children?: ReactNode;
  confirm?: string;
  pendingMessage?: string;
  id?: string;
}) {
  const [message, dispatch, pending] = useActionState(action, "");
  return <form className="form" id={id} action={dispatch} aria-busy={pending} onSubmit={(event) => {
    if (confirm && !window.confirm(confirm)) { event.preventDefault(); return; }
    if (event.currentTarget.closest(".apply-layout")) {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      startTransition(() => dispatch(data));
    }
  }}>
    {children}
    <button className="button" disabled={pending}>{pending ? "İşleniyor…" : label}</button>
    {pending && pendingMessage && <p className="action-pending" role="status"><span aria-hidden="true" />{pendingMessage}</p>}
    {!pending && message && <p className="action-feedback" role="status">{message}</p>}
  </form>;
}
