import { test, expect } from "@playwright/test";

// The Recite tray once hung from its button, which sits inside the dock, so it
// ran off narrow screens (left edge in LTR too, further in RTL).
test.describe("Recite tray on a phone", () => {
  test.use({ viewport: { width: 320, height: 700 } });

  for (const locale of ["en", "ar", "ur", "bn", "id", "tr"]) {
    test(`stays on screen (${locale})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem("ul.locale", l), locale);
      await page.goto("/surah/1");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      const recite = page.locator(".reader-dock .dock-lbtn[aria-pressed]");
      // Retried until hydration has attached the click handler.
      await expect(async () => {
        if ((await recite.getAttribute("aria-pressed")) !== "true") await recite.click();
        await expect(page.locator(".recite-tray")).toBeVisible({ timeout: 1000 });
      }).toPass();
      await expect(page.locator(".recite-tray")).toBeInViewport({ ratio: 1 });
    });
  }
});
