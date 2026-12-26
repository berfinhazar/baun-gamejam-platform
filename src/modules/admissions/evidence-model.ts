// Small Turkish nearest-neighbour classifier. Training phrases are synthetic.
// It labels text fragments, never applicants. Negative examples allow abstention.
const examples = {
  goal: [
    "Takım içinde oyun geliştirmeyi öğrenmek istiyorum", "Oyun tasarımında kendimi geliştirmek istiyorum",
    "Kendi oyunumu yapmak için katılıyorum", "Fikrimi oynanabilir bir prototipe dönüştürmek istiyorum",
    "Ekip çalışması deneyimi kazanmayı hedefliyorum", "Yeni insanlarla tanışıp birlikte proje üretmek",
    "Amacım oyun programlama konusunda pratik yapmak", "Bir ekipte oyun tasarlamayı öğrenmek istiyorum",
  ],
  project: [
    "Bir platform oyunu geliştirdim", "Bulmaca oyunu yaptım", "Oyun projesinde bölüm tasarımı yaptım",
    "Karakter çizimi ve animasyon hazırladım", "Bir game jam etkinliğine katıldım",
    "Unity ile iki boyutlu oyun yaptım", "Mobil uygulama geliştirdim", "Bir ekipte programcı olarak çalıştım",
    "Kendi oyunumu yayınladım", "Godot ile küçük bir prototip hazırladım",
  ],
  tool: [
    "Godot", "Unity", "Unreal Engine", "Blender", "Photoshop", "Figma", "Aseprite", "Krita", "GDScript",
    "C#", "C++", "Python", "JavaScript", "TypeScript", "Java", "Git", "Godot ve Blender",
    "Unity ve C# kullanıyorum", "Unreal Engine ve Blueprint", "Piskel", "GameMaker", "Construct",
  ],
  other: [
    "Deneyimim yok", "Oyun yapmadım", "Henüz oyun geliştirmedim", "Hiç proje yapmadım",
    "Unity bilmiyorum", "Katılmak istemiyorum", "Bir hedefim yok", "Araç kullanmıyorum", "Bilmiyorum",
  ],
};

function features(text: string) {
  const grams = new Set<string>();
  for (const token of text.toLocaleLowerCase("tr").match(/[\p{L}\d+#]+/gu) ?? []) {
    const word = "^" + token + "$";
    for (let i = 0; i + 2 < word.length; i++) grams.add(word.slice(i, i + 3));
  }
  return grams;
}

const corpus = Object.entries(examples).flatMap(([label, phrases]) =>
  phrases.map(phrase => ({ label, grams: features(phrase) })));

export function matchEvidence(text: string) {
  if (/(?:yok|değil|madım|medim|mıyorum|miyorum|bilmiyorum)\b/iu.test(text)) return null;
  const grams = features(text);
  if (!grams.size) return null;
  const best = new Map<string, number>();
  for (const row of corpus) {
    let shared = 0;
    for (const gram of row.grams) if (grams.has(gram)) shared++;
    const similarity = shared / Math.sqrt(grams.size * row.grams.size);
    best.set(row.label, Math.max(similarity, best.get(row.label) ?? 0));
  }
  const [first, second] = [...best].sort((a, b) => b[1] - a[1]);
  return first[0] !== "other" && first[1] >= .39 && first[1] - second[1] >= .09 ? first[0] : null;
}
