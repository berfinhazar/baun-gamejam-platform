import { expect, test } from "@playwright/test";

test.use({ javaScriptEnabled: false });

test("Giriş formu JavaScript hazırlanmadan gönderilemez", async ({ page }) => {
  await page.goto("/giris");
  await expect(page.locator("form").filter({ has: page.getByLabel("Parola", { exact: true }) }))
    .toHaveAttribute("method", "post");
  await expect(page.getByRole("button", { name: "Giriş yap", exact: true })).toBeDisabled();
});
