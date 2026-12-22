import { test, expect, type Locator } from "@playwright/test";

const box = async (l: Locator) => (await l.boundingBox())!;

// The Recite tray once floated from its button: it ran off narrow screens, then
// covered the Options panel. It now takes its own line, one panel at a time.
test.describe("Recite tray on a phone", () => {
  test.use({ viewport: { width: 320, height: 700 } });

  for (const locale of ["en", "ar", "ur", "bn", "id", "tr"]) {
    test(`stays on screen and covers nothing (${locale})`, async ({ page }) => {
      await page.addInitScript((l) => localStorage.setItem("ul.locale", l), locale);
      await page.goto("/surah/1");
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      const recite = page.locator(".reader-dock .dock-lbtn[aria-pressed]");
      const options = page.locator(".reader-dock .dock-lbtn[aria-expanded]");
      const tray = page.locator(".recite-tray");
      const panel = page.locator(".dock-options");
      // dispatchEvent, not click(): the tool's scroll-into-view can shift the
      // reader shell in right-to-left layouts, which would skew the geometry.
      // Retried until hydration has attached the click handler.
      await expect(async () => {
        if ((await options.getAttribute("aria-expanded")) !== "true")
          await options.dispatchEvent("click");
        await expect(panel).toBeVisible({ timeout: 1000 });
      }).toPass();

      await recite.dispatchEvent("click");
      await expect(panel).toBeHidden();
      await expect(tray).toBeInViewport({ ratio: 1 });
      const t = await box(tray);
      expect(t.y + t.height).toBeLessThanOrEqual((await box(recite)).y);

      // Options takes the tray's place; Recite brings it back, still on.
      await options.dispatchEvent("click");
      await expect(panel).toBeVisible();
      await expect(tray).toBeHidden();
      await recite.dispatchEvent("click");
      await expect(tray).toBeVisible();
      await expect(panel).toBeHidden();
      await expect(recite).toHaveAttribute("aria-pressed", "true");
    });
  }
});
