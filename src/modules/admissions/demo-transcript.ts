import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { degrees, PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { AcademicRecord, Program } from "../../db/demo-curricula";

/**
 * Follows the layout of a Turkish transcript so that reading and reviewing can be tried realistically.
 * It must never pass as a real one: there is no seal, barcode, QR code, identity number or verification
 * address, and every page says that the document is invented.
 */
export type DemoTranscript = { first: string; last: string; studentNumber: string; classYear: number; program: Program; record: AcademicRecord };

const fontFolder = "node_modules/dejavu-fonts-ttf/ttf";
const files = ["DejaVuSerifCondensed", "DejaVuSerifCondensed-Bold", "DejaVuSerifCondensed-Italic"];
let fontBytes: Promise<Buffer[]> | undefined;

const ink = rgb(0.08, 0.08, 0.08);
const shade = rgb(0.78, 0.78, 0.78);
const mark = rgb(0.75, 0.12, 0.12);
const left = 20;
const right = 575;
const columns = [
  ["Dersin Statüsü", "(Course Status)", 290], ["Öğretim Dili", "(Language)", 343], ["T", "", 377], ["U", "", 402], ["UK", "", 427],
  ["AKTS", "(ECTS)", 455], ["Not", "(Grade)", 484], ["Puan", "(Points)", 512], ["Açıklama", "(Comment)", 549],
] as const;
const scale = [
  ["AA", "4", "Başarılı", "(Successful)"], ["BA", "3,5", "Başarılı", "(Successful)"], ["BB", "3", "Başarılı", "(Successful)"],
  ["CB", "2,5", "Başarılı", "(Successful)"], ["CC", "2", "Başarılı", "(Successful)"], ["DC", "1,5", "Başarılı", "(Successful)"],
  ["DD", "1", "Başarılı", "(Successful)"], ["FF", "0", "Başarısız", "(Unsuccessful)"], ["DZ", "0", "Devamsız", "(Non Attendance)"],
] as const;
const terms = [
  ["AKTS:", "Avrupa Kredi Transfer Sistemi", "(European Credit Transfer and Accumulation System)"], ["G:", "Geçti", "(Pass)"],
  ["GNO:", "Genel Not Ortalaması", "(Cumulative Grade Point Average)"], ["S:", "Seçmeli", "(Elective Course)"],
  ["T:", "Teorik Ders Saati", "(Theoretical Course Hours)"], ["U:", "Uygulamalı Ders Saati", "(Practical Course Hours)"],
  ["UK:", "Ulusal Kredi", "(National Credits)"], ["Z:", "Zorunlu", "(Compulsory Course)"],
] as const;

export async function demoTranscript(person: DemoTranscript) {
  fontBytes ??= Promise.all(files.map(name => readFile(resolve(fontFolder, name + ".ttf"))));
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle("Kurgu örnek not dökümü");
  doc.setProducer("BAÜN Game Jam demo");
  doc.setCreator("BAÜN Game Jam demo");
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  const fonts: PDFFont[] = [];
  // Fixed names keep the bytes identical on every build, so the stored checksum stays valid.
  for (const [index, bytes] of (await fontBytes).entries()) fonts.push(await doc.embedFont(bytes, { subset: true, customName: files[index] }));
  const [regular, bold, italic] = fonts;

  let page: PDFPage;
  let y = 0;
  const text = (value: string, x: number, top: number, size = 7.6, font = regular, color = ink) =>
    page.drawText(value, { x, y: 842 - top, size, font, color });
  const middle = (value: string, center: number, top: number, size = 7.6, font = regular, color = ink) =>
    text(value, center - font.widthOfTextAtSize(value, size) / 2, top, size, font, color);
  const pair = (label: string, english: string, x: number, top: number) => {
    text(label, x, top);
    text(english, x, top + 8, 5.6, italic);
  };

  const open = () => {
    page = doc.addPage([595, 842]);
    page.drawText("KURGU ÖRNEK", { x: 110, y: 230, size: 74, font: bold, color: rgb(0.93, 0.93, 0.93), rotate: degrees(50) });
    middle("BAÜN GAME JAM · DEMO VERİSİ", 297, 32, 10.5);
    middle("(SAMPLE DATA, NOT A REAL PERSON)", 297, 45, 7, italic);
    middle("NOT DÖKÜM BELGESİ ÖRNEĞİ", 297, 59, 10.5);
    page.drawRectangle({ x: 463, y: 842 - 48, width: 112, height: 25, borderColor: mark, borderWidth: 1 });
    middle("KURGU BELGE", 519, 34, 7.6, bold, mark);
    middle("Resmî değildir", 519, 43, 6.4, regular, mark);
    text("Belge Tarihi: 21.12.2026", 480, 62, 7.2);
    const rows = [["Öğrenci No", "(Student ID)", person.studentNumber], ["Adı", "(Given Name)", person.first.toLocaleUpperCase("tr")],
      ["Soyadı", "(Surname)", person.last.toLocaleUpperCase("tr")]];
    rows.forEach(([label, english, value], index) => {
      text(label, left, 82 + index * 11, 7.8);
      text(english, left + regular.widthOfTextAtSize(label, 7.8) + 3, 82 + index * 11, 5.6, italic);
      text(": " + value, 125, 82 + index * 11, 7.8);
    });
    page.drawLine({ start: { x: left, y: 842 - 111 }, end: { x: right, y: 842 - 111 }, thickness: 1, color: ink });
    y = 128;
  };

  open();
  const { program, record, classYear } = person;
  const completed = record.terms.length;
  const facts: [string, string, string, string][][] = [
    [["Eğitim Birimi", "(Academic Unit)", program.faculty, `(${program.facultyEnglish})`], ["Kayıt Tarihi", "(Admission Date)", `${27 + record.admissionYear % 4}/08/${record.admissionYear}`, ""]],
    [["Programı/ABD/ASD", "(Program/Department)", program.name + " Pr.", `(${program.nameEnglish} Pr.)`], ["Giriş Türü", "(Entry Type)", "ÖSYS", "(OSYS)"]],
    [["Akademik Derece Türü", "(Type of Academic Degree)", program.degree, `(${program.degreeEnglish})`], ["Sınıfı / Dönemi", "(Year / Semester)", `${classYear}. Sınıf / ${completed} Dönem`, `(Year ${classYear} / ${completed} Semesters)`]],
    [["Öğretim Dili", "(Language of Instruction)", "Türkçe", "(Turkish)"], ["Not Sistemi", "(Grading System)", "4'lük Not Sistemi", "(4.0 Scale)"]],
    [["Eğitim ve Öğretim Türü", "(Type of Education)", "Örgün Öğretim", "(Formal Education)"], ["Genel Not Ortalaması", "(Cumulative GPA)", record.gpa, ""]],
    [["Program Türü", "(Program Type)", "Anadal", "(Major)"], ["Kredi Türü", "(Credit Type)", "Ulusal", "(National Credit System)"]],
    [["Öğrenim Durumu", "(Education Status)", "Aktif Öğrenci", "(Active Student)"], ["Başarılan Kredi", "(Credits Completed)", String(record.credits), ""]],
  ];
  for (const row of facts) {
    row.forEach(([label, english, value, valueEnglish], index) => {
      const x = index ? 340 : left;
      pair(label, english, x, y);
      // Values without a translation sit between the two label lines, as on the original layout.
      text(": " + value, x + (index ? 80 : 105), valueEnglish ? y : y + 4.5);
      if (valueEnglish) text(valueEnglish, x + (index ? 85 : 110), y + 8, 5.6, italic);
    });
    y += 21;
  }
  pair("ISCED Kodu", "(ISCED Code)", left, y);
  text(": " + program.isced, 125, y + 4.5);
  y += 32;

  const rowHeight = 15.4;
  const bottom = 765;
  const heading = (title: string, english: string) => {
    page.drawRectangle({ x: left, y: 842 - y - 13, width: right - left, height: 23, color: shade });
    text(title, left + 1, y, 7.6, bold);
    text(`(${english})`, left + 1, y + 8, 5.8, italic);
    for (const [label, second, center] of columns) {
      middle(label, center, second ? y : y + 4, 7.2, bold);
      if (second) middle(second, center, y + 8, 5.6, italic);
    }
    y += 23;
  };
  for (const item of record.terms) {
    if (y + 23 + rowHeight * 3 > bottom) open();
    heading(item.title, item.english);
    for (const course of item.courses) {
      if (y + rowHeight > bottom) open();
      text(course.code, left + 5, y);
      text(course.name, 75, y);
      text(`(${course.english})`, 75, y + 7, 5.4, italic);
      const values = [course.elective ? "S" : "Z", "Tr", course.theory, course.practice, course.credit, course.ects, course.grade, course.points, "G"];
      values.forEach((value, index) => middle(String(value), columns[index][2], y));
      y += rowHeight;
    }
    y += 24;
  }
  if (y > bottom - 20) open();
  text("GNO:", 145, y);
  text(record.gpa, 166, y);
  text("(CGPA)", 145, y + 8, 5.6, italic);

  open();
  text("Kısaltmalar", left, y, 7.8, bold);
  text("(Abbreviations)", left + 56, y, 5.8, italic);
  terms.forEach(([short, label, english], index) => {
    text(short, left, y + 18 + index * 20);
    pair(label, english, left + 38, y + 18 + index * 20);
  });
  text("Not Baremi", 300, y, 7.8, bold);
  text("(Grade Scale)", 352, y, 5.8, italic);
  ["Notlar", "Katsayılar", "Açıklamalar"].forEach((label, index) => text(label, 300 + index * 70, y + 18, 7.2, bold));
  scale.forEach(([grade, factor, label, english], index) => {
    text(grade, 306, y + 34 + index * 18);
    text(factor, 385, y + 34 + index * 18);
    pair(label, english, 440, y + 34 + index * 18);
  });
  middle("*** SON SATIR. BU BELGE GAME JAM DEMOSU İÇİN ÜRETİLMİŞTİR, GERÇEK BİR KİŞİYE AİT DEĞİLDİR. ***", 297, y + 230, 7, bold);

  const pages = doc.getPages();
  pages.forEach((current, index) => {
    page = current;
    page.drawRectangle({ x: left, y: 26, width: 500, height: 32, borderColor: rgb(0.5, 0.5, 0.5), borderWidth: 0.8, color: rgb(0.96, 0.96, 0.96) });
    text("Bu belge kurgudur. Ad, öğrenci numarası ve notlar rastgele üretilmiştir, resmî işlemde kullanılamaz ve doğrulanamaz.", left + 8, 797, 6.9);
    text("(This is an invented sample. The name, student number and grades are generated. It is not valid for any official use.)", left + 8, 808, 5.8, italic);
    text(`${index + 1} / ${pages.length}`, 548, 803, 7);
  });
  return Buffer.from(await doc.save());
}
