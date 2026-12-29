const TEXT = "Oyuna giden yol.";

/** Asıl başlık ve girdaptan çıkan kopyası aynı dizilişi kullanır. */
function PathTitleText() {
  return (
    <>
      <span className="world-path-word" aria-hidden="true"><span className="world-path-o">O</span><span data-from-letter>yuna</span></span>
      <span className="world-path-word" aria-hidden="true" data-from-letter>giden</span>
      <span className="world-path-word world-path-word-glow" aria-hidden="true" data-from-letter>yol.</span>
    </>
  );
}

export function PathTitle() {
  return <h2 className="world-path-title" aria-label={TEXT}><PathTitleText /></h2>;
}

/** Portal sahnesinin içindeki kopya (bkz. portal/handoff.ts) */
export function PathTitleFlight() {
  return <div className="world-path-title world-title-flight" data-title-flight aria-hidden="true"><PathTitleText /></div>;
}
