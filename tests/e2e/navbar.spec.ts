import { expect, test } from "@playwright/test";

const header = "header.trail-nav";

test("geniş ekranda bölüm, renk ve ses kaydırmayla değişir", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.locator(header);
  const links = page.getByRole("navigation", { name: "Ana gezinme" });
  await expect(nav).toHaveAttribute("data-region", "portal");

  const sound = page.getByRole("button", { name: "Ses" });
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await links.getByRole("link", { name: "Program" }).click();
  await expect(nav).toHaveAttribute("data-region", "camp");
  await expect(links.getByRole("link", { name: "Program" })).toHaveAttribute("aria-current", "location");
  expect((await page.locator("#program").boundingBox())!.y).toBeGreaterThanOrEqual((await nav.boundingBox())!.height);

  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await expect(sound).toContainText("Kamp ateşi");
  await links.getByRole("link", { name: "Oyunlar" }).click();
  await expect(sound).toContainText("Kristal mağara");

  // Başvuru başka sayfaya götürmez, formun bulunduğu bölüme kaydırır
  await links.getByRole("link", { name: "Başvuru" }).click();
  await expect(links.getByRole("link", { name: "Başvuru" })).toHaveAttribute("aria-current", "location");
  await expect(sound).toContainText("Kamp ateşi");
  await expect(page.locator("#basvuru").getByRole("heading", { level: 2 }).first()).toBeInViewport();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

  // Arşiv de ana sayfanın bir bölümüdür; aramalı tam liste kendi sayfasında kalır
  await links.getByRole("link", { name: "Arşiv" }).click();
  await expect(links.getByRole("link", { name: "Arşiv" })).toHaveAttribute("aria-current", "location");
  await expect(sound).toContainText("Eski harabe");
  await expect(page.getByRole("heading", { name: "Geçmişin izleri." })).toBeInViewport();
  await page.locator("#arsiv").getByRole("link", { name: "Arşivde ara" }).click();
  await expect(page).toHaveURL(/\/arsiv$/u);
  await expect(links.getByRole("link", { name: "Arşiv" })).toHaveAttribute("aria-current", "page");
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
});

test("girdap bitince başlık, hareketli kopyasıyla aynı yere oturur ve arada boş ekran kalmaz", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  const title = page.getByRole("heading", { name: "Oyuna giden yol." });
  const scrollTo = (part: number) => page.evaluate((at) => {
    const portal = document.querySelector<HTMLElement>("[data-portal-scene]")!;
    const range = portal.offsetHeight - portal.querySelector<HTMLElement>(".world-scene")!.offsetHeight;
    window.scrollTo(0, Math.ceil(range * at));
  }, part);
  await scrollTo(0.8);
  await expect(title).toHaveCSS("opacity", "0");
  await expect(page.locator("[data-title-flight]")).toBeVisible();
  await scrollTo(1);
  await expect(title).toHaveCSS("opacity", "1");
  await expect(page.locator("[data-title-flight]")).toBeHidden();
  const [landed, real] = await page.evaluate(() => ["[data-title-flight]", "h2.world-path-title"].map((from) => {
    const { x, y } = document.querySelector(`${from} .world-path-word:last-child`)!.getBoundingClientRect();
    return { x, y };
  }));
  expect(Math.abs(landed.x - real.x)).toBeLessThan(1);
  expect(Math.abs(landed.y - real.y)).toBeLessThan(2);
  await expect(page.locator("[data-level-card]").first()).toBeInViewport();
});

test("sayfa dururken navbardaki ışık titremez", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 740 });
  for (const path of ["/giris", "/kayit"]) {
    await page.goto(path, { waitUntil: "networkidle" });
    // Çubuğun alçaldığı eşiğin çevresi
    for (const top of [25, 28, 32]) {
      await page.evaluate((y) => window.scrollTo(0, y), top);
      await page.waitForTimeout(500);
      const places = await page.evaluate(() => new Promise<string[]>((resolve) => {
        const seen = new Set<string>();
        let frames = 0;
        const look = () => {
          const { x, y } = document.querySelector(".trail-light")!.getBoundingClientRect();
          seen.add(`${x.toFixed(1)},${y.toFixed(1)},${window.scrollY}`);
          if (++frames < 30) requestAnimationFrame(look); else resolve([...seen]);
        };
        look();
      }));
      expect(places, `${path} ${top}px`).toHaveLength(1);
    }
  }
});

for (const width of [320, 390, 768]) {
  test(`${width} pikselde menü klavyeyle açılır, kapanır ve taşmaz`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    await page.goto("/", { waitUntil: "networkidle" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

    const toggle = page.getByRole("button", { name: "Menü" });
    const box = (await toggle.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThan(width / 2);
    expect(box.y).toBeGreaterThan(740 / 2);
    await toggle.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("dialog", { name: "Menü" });
    await expect(menu).toBeVisible();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest("dialog"))).toBe(true);
    }
    // Kapatma düğmesi, menüyü açan düğmenin yerindedir
    const close = (await menu.getByRole("button", { name: "Kapat" }).boundingBox())!;
    expect(Math.abs(close.x - box.x) + Math.abs(close.y - box.y)).toBeLessThanOrEqual(2);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(toggle).toBeFocused();

    await toggle.click();
    await menu.getByRole("link", { name: "Oyunlar" }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator(header)).toHaveAttribute("data-region", "crystal");

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = page.getByRole("contentinfo").getByRole("link").last();
    await expect(async () => {
      const link = (await last.boundingBox())!;
      expect(link.y + link.height).toBeLessThanOrEqual((await toggle.boundingBox())!.y);
    }).toPass();
  });
}

test("hareket azaltıldığında menü ve gezinme çalışır", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Menü" }).click();
  await page.getByRole("dialog", { name: "Menü" }).getByRole("link", { name: "Arşiv" }).click();
  await expect(page).toHaveURL(/#arsiv$/u);
  await expect(page.getByRole("heading", { name: "Geçmişin izleri." })).toBeInViewport();
  await expect(page.locator("#arsiv .archive-card")).not.toHaveCount(0);
});
