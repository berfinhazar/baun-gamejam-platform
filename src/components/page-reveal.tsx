import type { ReactNode } from "react";

export function PageReveal({ children }: { children: ReactNode }) {
  return <div className="world-page-inner">{children}</div>;
}
