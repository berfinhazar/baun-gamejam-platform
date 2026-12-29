const TEXT = "Oyuna giden yol.";

/**
 * "Oyuna giden yol." başlığının harfleri. Asıl başlık ve girdaptan uçan kopyası
 * aynı dizilişi kullanır; kopya yerine oturunca harfler üst üste gelir.
 */
export function PathTitleText() {
  return TEXT.split(" ").map((word, index) => (
    <span className={word === "yol." ? "world-path-word world-path-word-glow" : "world-path-word"} key={word} aria-hidden="true">
      {[...word].map((letter, place) => (
        <span data-glyph className={!index && !place ? "world-path-ring" : undefined} key={place}>{letter}</span>
      ))}
    </span>
  ));
}

export function PathTitle() {
  return <h2 className="world-path-title" aria-label={TEXT}><PathTitleText /></h2>;
}

/** Portal sahnesinin içinde uçan kopya */
export function PathTitleFlight() {
  return <div className="world-path-title world-title-flight" data-title-flight aria-hidden="true"><PathTitleText /></div>;
}
