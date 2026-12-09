"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

type Field = {
  name: string;
  label: string;
  type?: "email" | "password" | "text";
  autoComplete?: string;
  defaultValue?: string;
  minLength?: number;
  maxLength?: number;
};

export function AuthForm({ endpoint, fields, submit, success, destination, values, secondary, confirmation }: {
  endpoint: string;
  fields: Field[];
  submit: string;
  success?: string;
  destination?: string;
  values?: Record<string, string | boolean>;
  secondary?: boolean;
  confirmation?: string;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || pending || (confirmation && !window.confirm(confirmation))) return;
    const form = event.currentTarget;
    setPending(true);
    setMessage("");
    setError(false);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), ...values }),
      });
      if (!response.ok) {
        const details = await response.json().catch(() => null);
        const safeMessage = typeof details?.message === "string" && response.status < 500
          ? details.message : "İşlem tamamlanamadı.";
        throw new Error(safeMessage);
      }
      if (destination) {
        router.replace(destination);
        router.refresh();
      } else {
        form.reset();
        setMessage(success ?? "İşlem tamamlandı.");
        router.refresh();
      }
    } catch (failure) {
      setError(true);
      setMessage(failure instanceof Error ? failure.message : "İşlem tamamlanamadı.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="form" method="post" onSubmit={handleSubmit} aria-busy={pending}>
      {fields.map(({ label, ...field }) => (
        <label key={field.name}>
          {label}
          <input {...field} required />
        </label>
      ))}
      <button className={secondary ? "button button-secondary" : "button"} disabled={!ready || pending}>
        {pending ? "İşleniyor…" : submit}
      </button>
      {message && <p className={error ? "form-error" : "form-success"} role={error ? "alert" : "status"}>{message}</p>}
    </form>
  );
}
