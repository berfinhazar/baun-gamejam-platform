"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function Live() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 15000);
    return () => clearInterval(timer);
  }, [router]);
  return <small>● CANLI · 15 saniyede bir yenilenir</small>;
}
