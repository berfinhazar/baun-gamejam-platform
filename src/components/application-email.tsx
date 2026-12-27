"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

const Address = createContext({ email: "", change: (_value: string) => {} });

export function ApplicationEmail({ children }: { children: ReactNode }) {
  const [email, change] = useState("");
  return <Address.Provider value={{ email, change }}>{children}</Address.Provider>;
}

export function EmailInput({ demo, mirror = false }: { demo: boolean; mirror?: boolean }) {
  const { email, change } = useContext(Address);
  if (mirror) return <input type="hidden" name="email" value={email} />;
  return <label>{demo ? "E-posta adresi" : "Üniversite e-postası"}
    <input type="email" name="email" value={email} autoComplete="email" required maxLength={254}
      placeholder={demo ? "E-posta adresini gir" : "Üniversite e-postanı gir"}
      onChange={e => change(e.target.value)} />
  </label>;
}
