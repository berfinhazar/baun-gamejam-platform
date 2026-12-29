const TEXT = "Oyuna giden yol.";

/** Asıl başlık ve girdabın içinden yaklaşan kopyası aynı dizilişi kullanır. */
function PathTitleText() {
  return TEXT.split(" ").map((word) => (
    <span className={word === "yol." ? "world-path-word world-path-word-glow" : "world-path-word"} key={word} aria-hidden="true">{word}</span>
  ));
}

export function PathTitle() {
  return <h2 className="world-path-title" aria-label={TEXT}><PathTitleText /></h2>;
}

/** Portal sahnesinin içindeki kopya (bkz. portal/handoff.ts) */
export function PathTitleFlight() {
  return <div className="world-path-title world-title-flight" data-title-flight aria-hidden="true"><PathTitleText /></div>;
}
