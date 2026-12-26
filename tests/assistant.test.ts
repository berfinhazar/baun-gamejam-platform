import { expect, it } from "vitest";
import { localEvidence, reviewText, validateObservations } from "../src/modules/admissions/assistant";

it("kimlik, iletişim, bağlantı ve belge alanlarını analize göndermez", () => {
  expect(reviewText([{key:"full_name",value:"Ad"}, {key:"transcript",value:"evrak"},
    {key:"motivation",value:"Oyun yazmak a@example.test https://example.test 5551234567"}]))
    .toEqual({motivation:"Oyun yazmak […] […] […]"});
});

it("yalnızca ilgili yanıtta birebir bulunan tek alıntıyı gösterir", () => {
  const row = { field: "tools", quote: "Godot", detail: "tool" };
  expect(validateObservations({observations: [row, row, {...row, field:"motivation"}]}, {tools:"Godot",motivation:"Godot"})).toEqual([row]);
  expect(validateObservations({observations:[row]}, {tools:"Unity"})).toEqual([]);
});

it("hedef, deneyim ve araç kanıtlarını ayırır, belirsiz veya olumsuz yanıtları atlar", () => {
  expect(localEvidence({motivation:"Bir ekipte oyun tasarlamayı öğrenmek istiyorum.", experience:"Bulmaca oyunu yaptım.", tools:"Godot ve Blender"}).map(item => item.detail)).toEqual(["goal","project","tool"]);
  expect(localEvidence({tools:"Unity bilmiyorum", experience:"Oyun yapmadım", motivation:"Merhaba"})).toEqual([]);
});
