/** Course lists for generated sample transcripts. Codes (O for örnek) and electives are invented, not an official curriculum. */
export type Course = { code: string; name: string; english: string; theory: number; practice: number; ects: number; elective: boolean };
export type Program = {
  department: string; faculty: string; facultyEnglish: string; name: string; nameEnglish: string;
  degree: string; degreeEnglish: string; isced: string;
  /** Invented unit numbers inside the student number. */
  unit: string; terms: Course[][];
};

// code | Turkish | English | theory | practice | ECTS | S for elective
function term(text: string): Course[] {
  return text.trim().split("\n").map((line) => {
    const [code, name, english, theory, practice, ects, elective] = line.trim().split("|");
    return { code, name, english, theory: Number(theory), practice: Number(practice), ects: Number(ects), elective: elective === "S" };
  });
}

const commonFall = `ORA1101|Atatürk İlkeleri ve İnkılap Tarihi I|Ataturk's Principles and History of Revolution I|2|0|2
  ORT1101|Türk Dili I|Turkish Language I|2|0|2
  ORY1101|Yabancı Dil I (İngilizce)|Foreign Language I (English)|2|0|2`;
const commonSpring = `ORA1201|Atatürk İlkeleri ve İnkılap Tarihi II|Ataturk's Principles and History of Revolution II|2|0|2
  ORT1201|Türk Dili II|Turkish Language II|2|0|2
  ORY1201|Yabancı Dil II (İngilizce)|Foreign Language II (English)|2|0|2`;
const scienceFall = `OMT1101|Matematik I|Mathematics I|3|1|5
  OFZ1101|Fizik I|Physics I|3|0|4
  OFZ1102|Fizik I Laboratuvarı|Physics I Laboratory|0|2|1`;
const scienceSpring = `OMT1201|Matematik II|Mathematics II|3|1|5
  OFZ1201|Fizik II|Physics II|3|0|4
  OFZ1202|Fizik II Laboratuvarı|Physics II Laboratory|0|2|1`;

const engineering = { faculty: "Mühendislik Fakültesi", facultyEnglish: "Faculty of Engineering", degree: "Lisans", degreeEnglish: "Bachelor's Degree" };
const arts = { faculty: "Güzel Sanatlar Fakültesi", facultyEnglish: "Faculty of Fine Arts", degree: "Lisans", degreeEnglish: "Bachelor's Degree", isced: "0211" };
const associate = { degree: "Ön Lisans", degreeEnglish: "Associate Degree" };

const computerProgramming = [
  term(`${commonFall}
  OBP1101|Programlama Temelleri|Fundamentals of Programming|3|1|6
  OBP1102|Web Tasarımının Temelleri|Fundamentals of Web Design|2|2|5
  OBP1103|Bilgisayar Donanımı|Computer Hardware|2|1|4
  OMT1102|Mesleki Matematik|Vocational Mathematics|3|0|4
  OBP1104|Ofis Yazılımları|Office Software|1|2|3|S`),
  term(`${commonSpring}
  OBP1201|Nesne Tabanlı Programlama I|Object Based Programming I|3|1|6
  OBP1202|Veritabanı ve Yönetimi|Database and Management|3|1|5
  OBP1203|Grafik ve Animasyon|Graphics and Animation|2|2|5
  OBP1204|Ağ Temelleri|Network Fundamentals|2|1|4
  OBP1205|Mesleki Etik|Professional Ethics|2|0|2|S`),
];

export const demoPrograms = {
  bm: { ...engineering, department: "baun-muhendislik-fakultesi-bilgisayar-muhendisligi", name: "Bilgisayar Mühendisliği", nameEnglish: "Computer Engineering", isced: "0714", unit: "90171",
    terms: [
      term(`${commonFall}
      ${scienceFall}
      OBM1101|Programlama I|Programming I|3|0|5
      OBM1102|Lineer Cebir|Linear Algebra|2|1|5
      OBM1103|Bilgisayar Mühendisliğine Giriş|Introduction to Computer Engineering|2|0|3
      OBM1104|Programlama Lab I|Programming Lab I|0|2|1`),
      term(`${commonSpring}
      ${scienceSpring}
      OBM1201|Ayrık Matematik|Discrete Mathematics|3|0|5
      OBM1202|Programlama II|Programming II|3|0|5
      OBM1203|Programlama Lab II|Programming Lab II|0|2|1
      OIS1201|İstatistik|Statistics|2|1|3`),
      term(`OBM2101|Diferansiyel Denklemler|Differential Equations|3|0|5
      OBM2102|Elektronik Devreler|Electronic Circuits|3|0|5
      OBM2103|Elektronik Devreler Lab.|Electronic Circuits Lab.|0|2|2
      OBM2104|Veri Yapıları ve Algoritmalar|Data Structures and Algorithms|3|0|5
      OBM2105|Nesneye Yönelik Programlama|Object Oriented Programming|3|0|5
      OBS3101|Mobil Uygulama Geliştirme|Mobile Application Development|3|0|5|S
      OSD2101|Proje Yönetimi|Project Management|2|0|3`),
      term(`OBM2201|Sayısal Tasarım|Digital Design|3|0|5
      OBM2202|Görsel Programlama|Visual Programming|3|0|5
      OBM2203|Nümerik Analiz|Numerical Analysis|3|0|5
      OBM2204|İnternet Programlama|Internet Programming|3|0|5
      OBM2205|Sayısal Tasarım Lab.|Digital Design Lab.|0|2|2
      OST2201|Teknik İletişim|Technical Communication|2|0|3|S`),
      term(`OBM3101|Bilgisayar Organizasyonu|Computer Organization|3|0|5
      OBM3102|Bilgisayar Ağları|Computer Networks|3|0|5
      OBM3103|Biçimsel Diller ve Otomatlar|Formal Languages and Automata|3|0|5
      OBM3104|Veritabanı Yönetim Sistemleri|Database Management Systems|3|0|5
      OBS3102|İnsan Bilgisayar Etkileşimi|Human Computer Interaction|3|0|5|S
      OIG3101|İş Sağlığı ve Güvenliği I|Occupational Health and Safety I|2|0|2`),
      term(`OBM3201|Mikroişlemciler ve Denetleyiciler|Microprocessors and Controllers|3|0|5
      OBM3202|İşletim Sistemleri|Operating Systems|3|0|5
      OBM3203|Algoritma Analizi|Analysis of Algorithms|3|0|5
      OBM3204|Mikroişlemciler ve Denetleyiciler Lab.|Microprocessors and Controllers Lab.|0|2|2
      OBS3201|Veri Madenciliği|Data Mining|3|0|5|S
      OIG3201|İş Sağlığı ve Güvenliği II|Occupational Health and Safety II|2|0|2`),
    ] },
  ee: { ...engineering, department: "baun-muhendislik-fakultesi-elektrik-elektronik-muhendisligi", name: "Elektrik-Elektronik Mühendisliği", nameEnglish: "Electrical and Electronics Engineering", isced: "0713", unit: "90172",
    terms: [
      term(`${commonFall}
      ${scienceFall}
      OEE1101|Elektrik-Elektronik Mühendisliğine Giriş|Introduction to Electrical and Electronics Eng.|2|0|3
      OEE1102|Bilgisayar Programlama|Computer Programming|2|2|5
      OKM1101|Genel Kimya|General Chemistry|3|0|4`),
      term(`${commonSpring}
      ${scienceSpring}
      OEE1201|Lineer Cebir|Linear Algebra|3|0|5
      OEE1202|C ile Programlama|Programming in C|2|2|5
      OEE1203|Ölçme Tekniği|Measurement Techniques|2|1|4`),
      term(`OEE2101|Devre Teorisi I|Circuit Theory I|4|0|6
      OEE2102|Devre Laboratuvarı I|Circuit Laboratory I|0|2|2
      OEE2103|Diferansiyel Denklemler|Differential Equations|3|0|5
      OEE2104|Sayısal Elektronik|Digital Electronics|3|0|5
      OEE2105|Elektromanyetik Alanlar|Electromagnetic Fields|3|0|5
      OSD2101|Girişimcilik|Entrepreneurship|2|0|3|S`),
      term(`OEE2201|Devre Teorisi II|Circuit Theory II|4|0|6
      OEE2202|Elektronik I|Electronics I|3|0|5
      OEE2203|Elektronik Laboratuvarı I|Electronics Laboratory I|0|2|2
      OEE2204|Sinyaller ve Sistemler|Signals and Systems|3|0|5
      OEE2205|Olasılık ve İstatistik|Probability and Statistics|3|0|4
      OST2201|İş Hukuku|Business Law|2|0|3|S`),
      term(`OEE3101|Elektronik II|Electronics II|3|0|5
      OEE3102|Mikroişlemciler|Microprocessors|3|0|5
      OEE3103|Mikroişlemci Laboratuvarı|Microprocessor Laboratory|0|2|2
      OEE3104|Kontrol Sistemleri|Control Systems|3|0|5
      OEE3105|Elektrik Makineleri I|Electrical Machines I|3|0|5
      OIG3101|İş Sağlığı ve Güvenliği I|Occupational Health and Safety I|2|0|2`),
      term(`OEE3201|Haberleşme Sistemleri|Communication Systems|3|0|5
      OEE3202|Güç Elektroniği|Power Electronics|3|0|5
      OEE3203|Sayısal İşaret İşleme|Digital Signal Processing|3|0|5
      OEE3204|Gömülü Sistemler|Embedded Systems|2|2|5|S
      OEE3205|Elektrik Makineleri II|Electrical Machines II|3|0|5
      OIG3201|İş Sağlığı ve Güvenliği II|Occupational Health and Safety II|2|0|2`),
    ] },
  em: { ...engineering, department: "baun-muhendislik-fakultesi-endustri-muhendisligi", name: "Endüstri Mühendisliği", nameEnglish: "Industrial Engineering", isced: "0788", unit: "90173",
    terms: [
      term(`${commonFall}
      ${scienceFall}
      OEN1101|Endüstri Mühendisliğine Giriş|Introduction to Industrial Engineering|2|0|3
      OEN1102|Teknik Resim|Technical Drawing|2|2|5
      OEK1101|Ekonomi|Economics|3|0|4`),
      term(`${commonSpring}
      ${scienceSpring}
      OEN1201|Python ile Programlama|Programming with Python|2|2|5
      OEN1202|Lineer Cebir|Linear Algebra|3|0|5
      OEN1203|Malzeme Bilgisi|Materials Science|3|0|4`),
      term(`OEN2101|Yöneylem Araştırması I|Operations Research I|3|1|6
      OEN2102|Olasılık Teorisi|Probability Theory|3|0|5
      OEN2103|Maliyet Muhasebesi|Cost Accounting|3|0|4
      OEN2104|İş Etüdü|Work Study|2|2|5
      OEN2105|Diferansiyel Denklemler|Differential Equations|3|0|5
      OSD2101|Girişimcilik|Entrepreneurship|2|0|3|S`),
      term(`OEN2201|Yöneylem Araştırması II|Operations Research II|3|1|6
      OEN2202|Mühendislik İstatistiği|Engineering Statistics|3|0|5
      OEN2203|Ergonomi|Ergonomics|2|1|4
      OEN2204|Mühendislik Ekonomisi|Engineering Economics|3|0|5
      OEN2205|Veritabanı Uygulamaları|Database Applications|2|2|5|S`),
      term(`OEN3101|Üretim Planlama ve Kontrol I|Production Planning and Control I|3|0|5
      OEN3102|Benzetim|Simulation|3|2|6
      OEN3103|Kalite Kontrol|Quality Control|3|0|5
      OEN3104|Tesis Planlama|Facilities Planning|3|0|5
      OIG3101|İş Sağlığı ve Güvenliği I|Occupational Health and Safety I|2|0|2`),
      term(`OEN3201|Üretim Planlama ve Kontrol II|Production Planning and Control II|3|0|5
      OEN3202|Karar Analizi|Decision Analysis|3|0|5
      OEN3203|Proje Yönetimi|Project Management|3|0|5
      OEN3204|Tedarik Zinciri Yönetimi|Supply Chain Management|3|0|5|S
      OIG3201|İş Sağlığı ve Güvenliği II|Occupational Health and Safety II|2|0|2`),
    ] },
  bpb: { ...associate, department: "baun-balikesir-meslek-yuksekokulu-bilgisayar-programciligi", faculty: "Balıkesir Meslek Yüksekokulu", facultyEnglish: "Balikesir Vocational School", name: "Bilgisayar Programcılığı", nameEnglish: "Computer Programming", isced: "0613", unit: "90331", terms: computerProgramming },
  bpe: { ...associate, department: "baun-edremit-meslek-yuksekokulu-bilgisayar-programciligi", faculty: "Edremit Meslek Yüksekokulu", facultyEnglish: "Edremit Vocational School", name: "Bilgisayar Programcılığı", nameEnglish: "Computer Programming", isced: "0613", unit: "90351", terms: computerProgramming },
  ani: { ...arts, department: "baun-guzel-sanatlar-fakultesi-cizgi-film-ve-animasyon", name: "Çizgi Film ve Animasyon", nameEnglish: "Cartoon and Animation", unit: "90241",
    terms: [
      term(`${commonFall}
      OCF1101|Temel Tasarım I|Basic Design I|2|4|7
      OCF1102|Desen I|Drawing I|2|4|6
      OCF1103|Canlandırma Tarihi|History of Animation|2|0|4
      OCF1104|Bilgisayara Giriş|Introduction to Computers|1|2|3`),
      term(`${commonSpring}
      OCF1201|Temel Tasarım II|Basic Design II|2|4|7
      OCF1202|Desen II|Drawing II|2|4|6
      OCF1203|Canlandırmanın İlkeleri|Principles of Animation|2|2|5
      OCF1204|Fotoğraf|Photography|1|2|3|S`),
      term(`OCF2101|İki Boyutlu Canlandırma I|2D Animation I|2|4|8
      OCF2102|Karakter Tasarımı I|Character Design I|2|2|6
      OCF2103|Senaryo Yazımı|Screenwriting|2|0|4
      OCF2104|Anatomi|Anatomy|2|2|5
      OCF2105|Sanat Tarihi I|History of Art I|2|0|4
      OSD2101|Girişimcilik|Entrepreneurship|2|0|3|S`),
      term(`OCF2201|İki Boyutlu Canlandırma II|2D Animation II|2|4|8
      OCF2202|Karakter Tasarımı II|Character Design II|2|2|6
      OCF2203|Storyboard|Storyboarding|2|2|5
      OCF2204|Üç Boyutlu Modelleme|3D Modelling|2|2|6
      OCF2205|Sanat Tarihi II|History of Art II|2|0|4`),
      term(`OCF3101|Üç Boyutlu Canlandırma I|3D Animation I|2|4|8
      OCF3102|Arka Plan Tasarımı|Background Design|2|2|6
      OCF3103|Ses Tasarımı|Sound Design|2|2|5
      OCF3104|Dijital Oyun Tasarımı|Digital Game Design|2|2|5|S
      OCF3105|Telif Hukuku|Copyright Law|2|0|3`),
      term(`OCF3201|Üç Boyutlu Canlandırma II|3D Animation II|2|4|8
      OCF3202|Kısa Film Projesi|Short Film Project|2|4|8
      OCF3203|Kurgu ve Görsel Efekt|Editing and Visual Effects|2|2|6
      OCF3204|Yeni Medya|New Media|2|0|4|S`),
    ] },
  gra: { ...arts, department: "baun-guzel-sanatlar-fakultesi-grafik-sanatlar", name: "Grafik Sanatlar", nameEnglish: "Graphic Arts", unit: "90242",
    terms: [
      term(`${commonFall}
      OGR1101|Temel Sanat Eğitimi I|Basic Art Education I|2|4|7
      OGR1102|Desen I|Drawing I|2|4|6
      OGR1103|Yazı ve Tipografiye Giriş|Introduction to Lettering and Typography|2|2|5
      OGR1104|Sanat Tarihi I|History of Art I|2|0|3`),
      term(`${commonSpring}
      OGR1201|Temel Sanat Eğitimi II|Basic Art Education II|2|4|7
      OGR1202|Desen II|Drawing II|2|4|6
      OGR1203|Bilgisayar Destekli Tasarım|Computer Aided Design|2|2|5
      OGR1204|Sanat Tarihi II|History of Art II|2|0|3`),
      term(`OGR2101|Grafik Tasarım I|Graphic Design I|2|4|8
      OGR2102|Tipografi I|Typography I|2|2|5
      OGR2103|İllüstrasyon I|Illustration I|2|2|6
      OGR2104|Fotoğraf|Photography|2|2|5
      OGR2105|Renk Bilgisi|Colour Theory|2|0|3
      OSD2101|Girişimcilik|Entrepreneurship|2|0|3|S`),
      term(`OGR2201|Grafik Tasarım II|Graphic Design II|2|4|8
      OGR2202|Tipografi II|Typography II|2|2|5
      OGR2203|İllüstrasyon II|Illustration II|2|2|6
      OGR2204|Baskı Teknikleri|Printing Techniques|2|2|5
      OGR2205|Görsel Algı|Visual Perception|2|0|4|S`),
      term(`OGR3101|Kurumsal Kimlik|Corporate Identity|2|4|8
      OGR3102|Arayüz Tasarımı|Interface Design|2|2|6
      OGR3103|Ambalaj Tasarımı|Packaging Design|2|2|6
      OGR3104|Hareketli Grafik|Motion Graphics|2|2|5|S
      OGR3105|Göstergebilim|Semiotics|2|0|3`),
      term(`OGR3201|Yayın Grafiği|Editorial Design|2|4|8
      OGR3202|Web Tasarımı|Web Design|2|2|6
      OGR3203|Afiş Tasarımı|Poster Design|2|2|6
      OGR3204|Çocuk Kitabı İllüstrasyonu|Children's Book Illustration|2|2|5|S
      OGR3205|Reklam Yazarlığı|Copywriting|2|0|3`),
    ] },
  gt: { ...associate, department: "baun-balikesir-meslek-yuksekokulu-grafik-tasarimi", faculty: "Balıkesir Meslek Yüksekokulu", facultyEnglish: "Balikesir Vocational School", name: "Grafik Tasarımı", nameEnglish: "Graphic Design", isced: "0211", unit: "90332",
    terms: [
      term(`${commonFall}
      OGT1101|Temel Sanat Eğitimi|Basic Art Education|2|2|6
      OGT1102|Desen|Drawing|2|2|5
      OGT1103|Bilgisayar Destekli Tasarım I|Computer Aided Design I|2|2|6
      OGT1104|Tipografi|Typography|2|1|4`),
      term(`${commonSpring}
      OGT1201|Grafik Tasarım I|Graphic Design I|2|2|6
      OGT1202|Bilgisayar Destekli Tasarım II|Computer Aided Design II|2|2|6
      OGT1203|İllüstrasyon|Illustration|2|2|5
      OGT1204|Fotoğraf|Photography|1|2|4
      OGT1205|Meslek Etiği|Professional Ethics|2|0|2|S`),
    ] },
  mim: { department: "baun-mimarlik-fakultesi-mimarlik", faculty: "Mimarlık Fakültesi", facultyEnglish: "Faculty of Architecture", degree: "Lisans", degreeEnglish: "Bachelor's Degree", name: "Mimarlık", nameEnglish: "Architecture", isced: "0731", unit: "90191",
    terms: [
      term(`${commonFall}
      OMM1101|Mimari Tasarıma Giriş|Introduction to Architectural Design|4|4|10
      OMM1102|Mimari Anlatım Teknikleri I|Architectural Presentation Techniques I|2|2|5
      OMM1103|Yapı Bilgisine Giriş|Introduction to Building Technology|2|1|4
      OMM1104|Mimarlık İçin Matematik|Mathematics for Architecture|2|0|3`),
      term(`${commonSpring}
      OMM1201|Mimari Tasarım I|Architectural Design I|4|4|10
      OMM1202|Mimari Anlatım Teknikleri II|Architectural Presentation Techniques II|2|2|5
      OMM1203|Yapı Bilgisi I|Building Technology I|2|2|5
      OMM1204|Mimarlık Tarihi I|History of Architecture I|2|0|3`),
      term(`OMM2101|Mimari Tasarım II|Architectural Design II|4|4|11
      OMM2102|Yapı Bilgisi II|Building Technology II|2|2|5
      OMM2103|Mimarlık Tarihi II|History of Architecture II|2|0|3
      OMM2104|Statik ve Mukavemet|Statics and Strength of Materials|3|0|4
      OMM2105|Bilgisayar Destekli Çizim|Computer Aided Drawing|2|2|5
      OSD2101|Girişimcilik|Entrepreneurship|2|0|3|S`),
      term(`OMM2201|Mimari Tasarım III|Architectural Design III|4|4|11
      OMM2202|Yapı Malzemesi|Building Materials|2|1|4
      OMM2203|Yapı Fiziği|Building Physics|2|0|4
      OMM2204|Üç Boyutlu Modelleme|3D Modelling|2|2|5|S
      OMM2205|Taşıyıcı Sistemler|Structural Systems|3|0|5`),
      term(`OMM3101|Mimari Tasarım IV|Architectural Design IV|4|4|12
      OMM3102|Koruma ve Restorasyon|Conservation and Restoration|2|2|5
      OMM3103|Şehircilik|Urban Planning|2|0|4
      OMM3104|Aydınlatma Tasarımı|Lighting Design|2|1|4|S
      OIG3101|İş Sağlığı ve Güvenliği I|Occupational Health and Safety I|2|0|2`),
      term(`OMM3201|Mimari Tasarım V|Architectural Design V|4|4|12
      OMM3202|Uygulama Projesi|Construction Documents|2|2|6
      OMM3203|Peyzaj Tasarımı|Landscape Design|2|1|4|S
      OMM3204|İmar Hukuku|Planning Law|2|0|3
      OIG3201|İş Sağlığı ve Güvenliği II|Occupational Health and Safety II|2|0|2`),
    ] },
} satisfies Record<string, Program>;

export type ProgramKey = keyof typeof demoPrograms;

const grades = [["AA", 4], ["BA", 3.5], ["BB", 3], ["CB", 2.5], ["CC", 2], ["DC", 1.5], ["DD", 1]] as const;
export type GradedCourse = Course & { credit: number; grade: typeof grades[number][0]; points: number };
export type AcademicRecord = {
  admissionYear: number; terms: { title: string; english: string; courses: GradedCourse[] }[]; credits: number; gpa: string;
};

/** The same seed always gives the same grades, so a transcript can be rebuilt on demand. */
function sequence(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Terms finished before the autumn of 2026. The average follows from the courses, as on a real transcript. */
export function academicRecord(program: Program, classYear: number, level: number, seed: number): AcademicRecord {
  const random = sequence(seed);
  const admissionYear = 2027 - classYear;
  const terms = program.terms.slice(0, (classYear - 1) * 2).map((courses, index) => {
    const year = admissionYear + Math.floor(index / 2);
    const fall = index % 2 === 0;
    return {
      title: `${year}-${year + 1} ${fall ? "Güz" : "Bahar"} Dönemi`, english: `${year}-${year + 1} ${fall ? "Fall" : "Spring"} Term`,
      courses: courses.map((course) => {
        const aim = level + (random() + random() - 1) * 1.3;
        const [grade, factor] = grades.reduce((best, item) => Math.abs(item[1] - aim) < Math.abs(best[1] - aim) ? item : best);
        const credit = course.theory + course.practice / 2;
        return { ...course, credit, grade, points: credit * factor };
      }),
    };
  });
  const all = terms.flatMap(item => item.courses);
  const credits = all.reduce((sum, course) => sum + course.credit, 0);
  const points = all.reduce((sum, course) => sum + course.points, 0);
  return { admissionYear, terms, credits, gpa: (Math.round(points / credits * 100) / 100).toFixed(2) };
}
