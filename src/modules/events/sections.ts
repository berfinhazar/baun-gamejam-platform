/** Etkinlik sayfasında sırası ve görünürlüğü ayarlanabilen bölümler. */
export const pageSections = {
  notices: "Duyurular", program: "Eğitim programı", rules: "Kurallar", theme: "Yarışma teması", people: "Eğitmenler ve jüri",
  games: "Yayınlanan oyunlar", awards: "Ödüller", sponsors: "Sponsorlar", faqs: "Sık sorulan sorular",
} as const;

export type PageSection = keyof typeof pageSections;

/** Kayıtlı düzen boşsa bütün bölümler varsayılan sırayla gösterilir. */
export function sectionOrder(layout: unknown): PageSection[] {
  const saved = Array.isArray(layout) ? layout.filter((key): key is PageSection => typeof key === "string" && Object.hasOwn(pageSections, key)) : [];
  return saved.length ? saved : Object.keys(pageSections) as PageSection[];
}
