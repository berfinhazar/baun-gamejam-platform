/** Formun hangi etkinlikte hangi işlemi yaptığını taşıyan gizli alanlar. Yetki sunucuda yeniden denetlenir. */
export function ScopeFields(values: Record<string, string>) {
  return <>{Object.entries(values).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}</>;
}
