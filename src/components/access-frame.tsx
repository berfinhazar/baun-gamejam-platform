import type { ReactNode } from "react";
import styles from "./access-frame.module.css";

export function AccessFrame({ title, label, children }: {
  title: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.frame}>
      <div className={styles.content}>
        <span className={styles.label}>{label}</span>
        <h1>{title}</h1>
        {children}
      </div>
      <div className={styles.portal} aria-hidden="true" />
    </section>
  );
}
