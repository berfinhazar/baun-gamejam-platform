export function calculatePayout(rate: bigint, minutes: number) {
  if (rate < 0n || !Number.isSafeInteger(minutes) || minutes < 0) throw new RangeError("Geçersiz ücret veya süre.");
  return (rate * BigInt(minutes) + 30n) / 60n;
}
