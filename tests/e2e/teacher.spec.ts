import { PDFDocument } from "pdf-lib";
import { expect, test } from "@playwright/test";

const baseURL = "http://127.0.0.1:3318";
test.use({ baseURL, channel: "chrome", reducedMotion: "reduce" });
test.skip(process.env.LOCAL_DEMO_TEST !== "true", "Yalnızca ayrılmış yerel demo");

for (const slug of ["kayip-sinyal", "kristal-hafiza"]) {
  test(slug + " ayrı origin üzerinde oynanabiliyor", async ({ page }) => {
    await page.goto("/etkinlik/demo-arsiv/oyun/" + slug);
    await page.getByRole("link", { name: /Şimdi oyna/ }).click();
    await expect(page.locator("iframe")).toHaveAttribute("src", "http://localhost:3319/" + slug + "/index.html");
    const game = page.frameLocator("iframe");
    if (slug === "kayip-sinyal") {
      await game.locator("#start").click();
      await expect(game.locator("#start")).not.toHaveText("Başlat");
    } else {
      const tile = game.locator("#tiles button").first();
      await tile.click();
      await expect(tile).not.toHaveText("?");
    }
  });
}

test("Boş başvuru, kod, hoca incelemesi ve liste önizlemesi", async ({ page }) => {
  await page.goto("/kayit");
  const serial = String(Date.now()).slice(-9);
  const name = "Kamp Oyuncusu " + serial;
  const main = page.locator(".apply-main");
  await expect(main.locator('[name="fullName"]')).toHaveValue("");
  await expect(main.locator('[name="studentNumber"]')).toHaveValue("");
  const address = "test" + serial + "@example.test";
  const inbox = process.env.MAILPIT_URL;
  if (!inbox) {
    await page.getByPlaceholder("E-posta adresini gir").fill(address);
    await expect(page.locator(".apply-verify")).not.toContainText("Takma ad");
    test.skip(true, "Tam gönderim testi için yerel Mailpit gerekli.");
    return;
  }
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(inbox)) throw Error("Yerel posta kutusu gerekli");
  await page.getByPlaceholder("E-posta adresini gir").fill(address);
  await page.getByRole("button", { name: "Kod gönder" }).click();
  const feedback = page.locator(".apply-verify .action-feedback");
  await expect(feedback).toContainText("Kod e-postana gönderildi");
  await expect(feedback).not.toContainText(/[A-F0-9]{12}/);
  const result = await page.request.get(inbox + "/api/v1/search?query=" + encodeURIComponent("to:" + address));
  const [message] = (await result.json()).messages;
  const text = (await (await page.request.get(inbox + "/api/v1/message/" + message.ID)).json()).Text;
  const code = text.match(/[A-F0-9]{12}/)?.[0];
  if (!code) throw Error("Kod alınamadı");
  await page.getByLabel("E-postana gelen kod").fill(code);
  const values = { fullName:name, phone:"0000000000", studentNumber:serial, classYear:"2",
    "custom.tools":"Godot ve Blender", "custom.experience":"Bulmaca oyunu yaptım.", "custom.motivation":"Bir ekipte oyun tasarlamayı öğrenmek istiyorum." };
  for (const [key, value] of Object.entries(values)) await main.locator('[name="' + key + '"]').fill(value);
  const search = main.getByRole("combobox", { name: "Fakülte ve bölüm" });
  await search.fill("bilgisayar programciligi");
  await expect(main.getByRole("option").filter({hasText:"Bilgisayar Programcılığı"})).toHaveCount(3);
  await main.getByRole("option").filter({hasText:"Edremit Meslek"}).click();
  await expect(main.getByRole("status").filter({hasText:"Edremit Meslek"})).toBeVisible();
  await search.fill("olmayanbolum");
  await expect(main.locator('[name="departmentId"]')).toHaveValue("");
  await expect(main.getByText(/Sonuç bulunamadı/)).toBeVisible();
  await search.fill("bilgisayar muh");
  await search.press("Enter");
  await expect(search).toHaveValue("Bilgisayar Mühendisliği");
  await main.locator('[name="categoryId"]').selectOption({ index: 1 });
  await expect(main.locator('a[download]')).toHaveCount(0);
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText("ID " + serial + "  DNO 3.10   GANO: 2,84 / 4,00");
  await main.locator("#transcript").setInputFiles({name:"test.pdf", mimeType:"application/pdf", buffer:Buffer.from(await pdf.save())});
  await main.locator("form").evaluate(form => {
    const forged = document.createElement("input");
    forged.type = "hidden"; forged.name = "gpa"; forged.value = "4.00"; form.appendChild(forged);
  });
  await main.getByRole("button", { name: "Başvuruyu kaydet" }).click();
  await expect(main.locator(".action-feedback")).toContainText("2,84", {timeout:15000});
  await expect(main.locator(".action-feedback")).toContainText("kaydedildi");
  await page.goto("/giris");
  await page.getByRole("link", { name: /Hoca girişi/ }).click();
  await page.getByLabel("Kullanıcı adı", { exact: true }).fill("hoca");
  await page.getByLabel("Parola", { exact: true }).fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Hoca paneline gir" }).click();
  await page.locator("section.card").filter({hasText:"GameJam III"}).getByRole("link",{name:/Başvuruları incele/}).click();
  const article = page.locator("article").filter({hasText:name});
  await expect(article).toContainText("Bilgisayar Mühendisliği · Mühendislik Fakültesi");
  await expect(article).not.toContainText(address);
  await expect(article).toContainText("PDF okuması · 2,84");
  await expect(article.getByText("Transkripti indir")).toHaveCount(0);
  await expect(article).toContainText("PDF saklanmadı");
  const href = "/api/transkript/" + (await article.getAttribute("id"))!.slice("aday-".length);
  expect((await page.request.get(href)).status()).toBe(404);
  const guest = await page.context().browser()!.newContext({baseURL});
  try { expect((await guest.request.get(href!)).status()).toBe(401); } finally { await guest.close(); }
  await expect(article.locator(".review-hints")).toContainText("Godot ve Blender");
  await page.getByRole("link", { name: "Asil ve yedek listesini önizle" }).click();
  await expect(page.locator("#liste")).toContainText(name);
});

test("Mobilde fakülte kısaltması ve Türkçe karakterlerle bölüm bulunur", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 830 });
  await page.goto("/kayit");
  const search = page.getByRole("combobox", {name:"Fakülte ve bölüm"});
  await search.fill("İİBF işletme");
  await expect(page.getByRole("option").filter({hasText:"İktisadi ve İdari"})).toHaveCount(2);
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(search).toHaveValue("İşletme (İngilizce)");
  await search.fill("sindirgi myo asc");
  await page.getByRole("option", {name:/Aşçılık/}).click();
  await expect(search).toHaveValue("Aşçılık");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("Etkinlik geçmişi ile ders başvurusu ayrı gösterilir", async ({page}) => {
  await page.goto("/kayit");
  await expect(page.locator(".apply-layout")).not.toContainText(/deneme|demo|29 Kasım 2026/i);
  await expect(page.locator(".apply-heading")).not.toContainText("2027");
  await page.getByRole("link", {name:/Etkinlik bilgileri/}).click();
  await expect(page.locator(".edition-schedule")).toContainText("29 Kasım 2026");
  await expect(page.getByRole("link", { name: /Rosewood/ })).toHaveCount(1);
  await expect(page.getByText("Kurallar", {exact:true})).toBeVisible();
  await expect(page.locator(".edition-rules")).toContainText("16 yazılımcı");
  await page.goto("/arsiv");
  await expect(page.locator(".archive-card[data-art]")).toHaveCount(3);
  await page.locator('[name="q"]').fill("girlboost");
  await page.getByRole("button", {name:/Filtrele/}).click();
  await expect(page.locator(".archive-card")).toHaveCount(1);
  await page.locator(".archive-card").click();
  await expect(page.locator(".edition-podium li").first()).toContainText("GirlBoost");
  await page.setViewportSize({width:390,height:830});
  for (const year of [2024,2025,2026]) {
    await page.goto("/arsiv/" + year);
    await expect(page.locator(".edition-schedule")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
});
