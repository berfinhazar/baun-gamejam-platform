const program = "https://www.bauntek.com.tr/bauntek/oyun_gelistirme_kampi_gamejam_";
export const jamTitle = "Oyun Geliştirme Kampı + GameJam III";
export const jamVenue = "Balıkesir Teknokent Ön Kuluçka Merkezi";
export const applicationDeadline = "29 Kasım 2026";
export const jamRules = [
  "Kamp ve yarışma ücretsizdi. Kontenjan 16 yazılımcı ve 8 tasarımcı olarak açıklandı.",
  "Tüm derslere katılım zorunluydu. 6 Aralık oturumu çevrim içi, diğer eğitimler Teknokent’teydi.",
  "Yalnızca kamp katılımcıları yarışabildi. Her ekip iki yazılımcı ve bir tasarımcıdan oluştu.",
  "19 Aralık’taki tema açıklamasına yüz yüze katılım zorunluydu. Oyunların 21 Aralık saat 23.59’a kadar yüklenmesi istendi.",
  "Jüri önünde sunum yapan ekipler arasından ilk üçüne ödül, kazanan ekibe mağazada yayın desteği duyuruldu.",
];

export type Edition = {
  year: number; title: string; dates: string; summary: string; highlight: string; art: string;
  schedule: [string, string][]; podium?: string[]; games?: [string, string][]; sources: [string,string][];
};

export const third: Edition = {
  year: 2026, title: "GameJam III", dates: "5–24 Aralık 2026", art: "portal-3840",
  highlight: "Zaman · 9 oyun başvurusu",
  summary: "Zaman temasıyla çalışan takımlar, iki hafta sonuna yayılan eğitimlerin ardından üç günlük oyun maratonunda buluştu.",
  schedule: [
    [applicationDeadline, "Başvuru dönemi kapandı."],
    ["5–6 Aralık", "Temel Unity eğitimi · 10.00–17.00. İlk gün Teknokent’te, ikinci gün çevrim içi."],
    ["12–13 Aralık", "İleri Unity, Blender ile 3B modelleme ve yapay zekâ araçları · 10.00–17.00. Sanat, ekip kurma ve oyun yayınlama oturumları."],
    ["19 Aralık", "Teknokent’te tema açıklaması ve geliştirme başlangıcı."],
    ["21 Aralık", "Oyun yükleme için son saat 23.59."],
    ["24 Aralık", "Duyurulan jüri sunumları ve ödül töreni."],
  ],
  games: [
    ["Before It Fades", "https://ulkucigdemkurt.itch.io/before-it-fades"],
    ["Biraz Daha", "https://aykansanal.itch.io/biraz-daha"],
    ["Dreams on Rewind", "https://sarpyuksel.itch.io/dreams-on-rewind"],
    ["DURAKLAMA", "https://gelenbeviahmet.itch.io/duraklama"],
    ["Fall of Time", "https://mertgndzz.itch.io/fall-of-time"],
    ["Nova: Lost Memories", "https://busraak24.itch.io/nova-lost-memories"],
    ["Rosewood", "https://azracetin335815-ux.itch.io/rosewood"],
    ["SCOLINO", "https://goncakln.itch.io/scolno"],
    ["The Years Between", "https://dioganos.itch.io/the-years-between"],
  ],
  sources: [
    ["Teknokent · Kamp programı", program + "2026"],
    ["Teknokent · Kabul duyurusu", "https://www.bauntek.com.tr/bauntek/haber/766"],
    ["itch.io · Tema ve jüri ölçütleri", "https://itch.io/jam/bauntekoyunmaratonu3"],
    ["itch.io · 9 oyunu keşfet", "https://itch.io/jam/bauntekoyunmaratonu3/entries"],
  ],
};

export const editions: Edition[] = [
  third,
  {
    year: 2025, title: "GameJam II", dates: "29 Kasım – 14 Aralık 2025", art: "game-jam",
    highlight: "Birinci takım · GirlBoost",
    summary: "Unity ve Blender atölyelerinin ardından ekipler oyunlarını Demo Day’de jüriye sundu. GirlBoost birinciliği kazandı.",
    schedule: [
      ["29–30 Kasım", "Unity’ye giriş ve uygulamalı oyun geliştirme."],
      ["6–7 Aralık", "İleri Unity, örnek proje ve Blender atölyeleri."],
      ["13–14 Aralık", "Geliştiricilerin rehberliğinde takım çalışması."],
      ["17 Aralık", "Üniversitenin Demo Day sonuç haberi yayımlandı."],
    ],
    podium: ["GirlBoost", "Souls Fedaileri", "Düşbaz Game"],
    sources: [
      ["Teknokent · Kamp programı", program + "2025"],
      ["BAÜN · Demo Day sonuçları", "https://balikesir.edu.tr/haberler/baunlu-genc-oyun-gelistiriciler-projelerini-balikesir-teknokentte-sergiledi-202512171248"],
      ["itch.io · Maraton oyunları", "https://itch.io/jam/bauntek-oyun-maratonu"],
    ],
  },
  {
    year: 2024, title: "GameJam I", dates: "12 Kasım – 15 Aralık 2024", art: "archive",
    highlight: "Birinci takım · Trinova",
    summary: "İlk kampta üç kişilik takımlar mobil oyun geliştirdi. Jüri değerlendirmesi sonunda Trinova, Se7en ve Taxi Driver dereceye girdi.",
    schedule: [
      ["12 Kasım – 5 Aralık", "Teknokent’te salı ve perşembe günleri 17.00–20.00 arasında kamp dersleri."],
      ["5–15 Aralık", "Mobil oyun geliştirme süreci."],
      ["10 ve 12 Aralık", "Takımlar için oyun geliştirme rehberliği."],
    ],
    podium: ["Trinova", "Se7en", "Taxi Driver"],
    sources: [
      ["Teknokent · Kamp programı", program + "2024"],
      ["BAÜN Haber · Ödül töreni videosu", "https://www.youtube.com/watch?v=UYvaLoORp_4"],
      ["Türkiye Milat · Yarışma sonuçları", "https://turkiyemilat.com/baun-teknokentte-heyecan-dolu-gamejam-2024te-once-oyun-sonra-odul/"],
    ],
  },
];

export function findEditions(year: number | undefined, query: string) {
  const normalize = (s: string) => s.toLocaleLowerCase("tr").replaceAll("ı", "i")
    .normalize("NFD").replace(/\p{M}|[^a-z0-9]/gu, "");
  return editions.filter(e => (!year || year === e.year) &&
    normalize([e.title, e.dates, e.summary, e.highlight, ...e.podium ?? [], ...e.games?.map(([title]) => title) ?? []].join(" ")).includes(normalize(query)));
}
