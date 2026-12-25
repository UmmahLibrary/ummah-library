import { expect, test, type Page } from "@playwright/test";

/**
 * Audio follow, deep links and keyboard focus all call `scrollIntoView`, which
 * also scrolls an `overflow: hidden` ancestor. The reader can't scroll that back,
 * so the top of the screen stays cut off.
 */

/** Frames that clip their content yet have been scrolled. */
function scrolledClippingFrames(page: Page) {
  return page.evaluate(() => {
    const targets = [...document.querySelectorAll<HTMLElement>("main *")].filter(
      (e) => e.offsetParent !== null,
    );
    const step = Math.max(1, Math.floor(targets.length / 60));
    for (let i = 0; i < targets.length; i += step)
      targets[i]!.scrollIntoView({ block: "center" });
    targets.at(-1)?.scrollIntoView({ block: "center" });

    return [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((e) => {
        const s = getComputedStyle(e);
        return (
          e.clientHeight > 40 &&
          ((s.overflowY === "hidden" && e.scrollTop !== 0) ||
            (s.overflowX === "hidden" && e.scrollLeft !== 0))
        );
      })
      .map((e) => `${e.tagName}.${e.className} top=${e.scrollTop} left=${e.scrollLeft}`);
  });
}

const PAGES = ["/surah/1", "/juz/30", "/prayer", "/tools", "/zakat", "/duas", "/settings"];
const SIZES = [
  { width: 360, height: 660 },
  { width: 1280, height: 720 },
];

test.describe("no screen can be left scrolled and stuck", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("ul.locale", "ur");
      localStorage.setItem("ul.onboarded", "1");
    });
  });

  for (const viewport of SIZES) {
    for (const path of PAGES) {
      test(`${path} at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto(path);
        await expect(page.locator("main").first()).toBeVisible();
        await page.waitForLoadState("networkidle");
        expect(await scrolledClippingFrames(page)).toEqual([]);
      });
    }
  }
});
