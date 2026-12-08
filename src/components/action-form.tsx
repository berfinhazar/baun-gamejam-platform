"use client";

import { useActionState, type ReactNode } from "react";

export function ActionForm({ action, label, children, confirm }: {
  action: (state: string, data: FormData) => Promise<string>;
  label: string;
  children?: ReactNode;
  confirm?: string;
}) {
  const [message, dispatch, pending] = useActionState(action, "");
  return <form className="form" action={dispatch} aria-busy={pending} onSubmit={(event) => {
    if (confirm && !window.confirm(confirm)) event.preventDefault();
  }}>
    {children}
    <button className="button" disabled={pending}>{pending ? "İşleniyor…" : label}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}
