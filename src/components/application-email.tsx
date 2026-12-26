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
  if (demo) return <label>Deneme e-postası
    <input required autoComplete="off" placeholder="Bir takma ad gir" pattern="[a-zA-Z0-9_]{3,40}"
      title="3–40 harf, sayı veya alt çizgi" value={email.split("@")[0]}
      onChange={e => change(e.target.value ? e.target.value + "@students.gamejam.example.test" : "")} />
    <input type="hidden" name="email" value={email} />
    <small>{email || "Takma adınla geçici bir deneme adresi oluşturulur."}</small>
  </label>;
  return <label>Üniversite e-postası
    <input type="email" name="email" value={email} autoComplete="email" required maxLength={254}
      placeholder="Üniversite e-postanı gir"
      onChange={e => change(e.target.value)} />

  </label>;
}
