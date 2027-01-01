import { expect, test } from "@playwright/test";

test("Organizatör aday listesini birleşik filtrelerle daraltabilir", async ({ page }) => {
  test.skip(process.env.APP_ENV !== "test" || !process.env.DEMO_PASSWORD);
  await page.goto("/giris");
  await page.getByLabel("E-posta", { exact: true }).fill("organizer@gamejam.example.test");
  await page.getByLabel("Parola", { exact: true }).fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(page).toHaveURL(/\/panel$/u, { timeout: 60_000 });
  await page.goto("/panel/etkinlikler/c0de0000-0000-4000-8000-000000000100/basvurular");
  await page.getByRole("combobox", { name: /Öğrencilik belgesi/ }).selectOption("pending");
  await page.getByLabel("Henüz puanlanmamış olanlar").check();
  await page.getByLabel("Sınıf", { exact: true }).fill("20");
  await page.getByRole("button", { name: "Filtrele" }).click();
  await expect(page).toHaveURL(/unscored=1/);
  await expect(page.getByText("Bu filtreye uyan başvuru yok.")).toBeInViewport();
  await expect(page.getByRole("status").filter({ hasText: "0 aday bulundu" })).toBeInViewport();
  await expect(page.getByRole("combobox", { name: /Öğrencilik belgesi/ })).toHaveValue("pending");
});
