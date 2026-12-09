"use client";

import { useActionState, type ReactNode } from "react";

export function ActionForm({ action, label, children, confirm, pendingMessage }: {
  action: (state: string, data: FormData) => Promise<string>;
  label: string;
  children?: ReactNode;
  confirm?: string;
  pendingMessage?: string;
}) {
  const [message, dispatch, pending] = useActionState(action, "");
  return <form className="form" action={dispatch} aria-busy={pending} onSubmit={(event) => {
    if (confirm && !window.confirm(confirm)) event.preventDefault();
  }}>
    {children}
    <button className="button" disabled={pending}>{pending ? "İşleniyor…" : label}</button>
    {pending && pendingMessage && <p className="action-pending" role="status"><span aria-hidden="true" />{pendingMessage}</p>}
    {!pending && message && <p className="action-feedback" role="status">{message}</p>}
  </form>;
}
