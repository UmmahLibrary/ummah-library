import { test, expect, type Page } from "@playwright/test";

/** How far each piece of a box pokes out past the screen edge, in px. */
const overflow = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((els) =>
    els.reduce((worst, el) => {
      const r = el.getBoundingClientRect();
      return Math.max(worst, -r.left, r.right - document.documentElement.clientWidth);
    }, 0),
  );

test.describe("phone layout", () => {
  test.use({ viewport: { width: 320, height: 700 } });

  for (const locale of ["en", "ur"]) {
    test(`settings chips, tracker and fasting grid fit the screen (${locale})`, async ({
      page,
    }) => {
      await page.addInitScript((l) => localStorage.setItem("ul.locale", l), locale);
      for (const [route, selector] of [
        ["/settings", ".settings-chip"],
        ["/tracker", "main button"],
        ["/ramadan", "main button"],
      ] as const) {
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator(selector).first()).toBeVisible();
        expect(await overflow(page, selector), route).toBeLessThanOrEqual(1);
      }
    });
  }

  test("Urdu headings get Nastaliq line height", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("ul.locale", "ur"));
    await page.goto("/settings");
    await expect(page.locator("html")).toHaveAttribute("lang", "ur");
    const ratio = await page
      .locator(".settings-section h2")
      .first()
      .evaluate((el) => {
        const s = getComputedStyle(el);
        return parseFloat(s.lineHeight) / parseFloat(s.fontSize);
      });
    expect(ratio).toBeGreaterThanOrEqual(2);
  });
});
