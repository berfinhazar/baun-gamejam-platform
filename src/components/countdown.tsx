"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Süre dolunca sayfa yenilenir. Kapanış ve tema açıklama kararı her zaman sunucuda verilir. */
export function Countdown({ until, now, label }: { until: Date; now: Date; label: string }) {
  const router = useRouter();
  const target = until.getTime();
  const [left, setLeft] = useState(target - now.getTime());
  useEffect(() => {
    // Cihaz saati yanlış olabilir: sunucunun bildirdiği süreden geçen zaman düşülür.
    const total = target - now.getTime();
    const start = performance.now();
    const timer = setInterval(() => {
      const rest = total - (performance.now() - start);
      setLeft(rest);
      if (rest > 0) return;
      clearInterval(timer);
      router.refresh();
    }, 1000);
    return () => clearInterval(timer);
  }, [target, now, router]);

  const seconds = Math.max(0, Math.floor(left / 1000));
  const parts = [[Math.floor(seconds / 86400), "gün"], [Math.floor(seconds / 3600) % 24, "saat"], [Math.floor(seconds / 60) % 60, "dk"], [seconds % 60, "sn"]] as const;
  return <div className="countdown" role="timer" aria-label={label}>
    <span>{label}</span>
    {parts.map(([value, unit]) => <span className="countdown-part" key={unit}><strong>{String(value).padStart(2, "0")}</strong> {unit}</span>)}
  </div>;
}
