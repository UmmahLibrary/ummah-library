/**
 * Keeping the recitation on screen. An āyah can be taller than the screen (word
 * by word, with transliteration and translation), so centring it would push the
 * words being recited off the top. Such an āyah is aligned to its start, and the
 * view then follows the highlighted word.
 */

/** Room kept between the recited word and the edge of the reading area. */
const EDGE = 8;

/** The visible top and bottom of whatever scrolls `el`: a reader pane or the window. */
function visibleArea(el: Element): { top: number; bottom: number } {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      const r = node.getBoundingClientRect();
      return { top: Math.max(0, r.top), bottom: Math.min(window.innerHeight, r.bottom) };
    }
  }
  return { top: 0, bottom: window.innerHeight };
}

/** Bring the āyah that started reciting into view. */
export function followAyah(el: HTMLElement, behavior: ScrollBehavior): void {
  const area = visibleArea(el);
  const tall = el.getBoundingClientRect().height > (area.bottom - area.top) * 0.8;
  el.scrollIntoView({ behavior, block: tall ? "start" : "center" });
}

/** Scroll only if the recited word has left the screen. */
export function followWord(word: HTMLElement, behavior: ScrollBehavior): void {
  const area = visibleArea(word);
  const r = word.getBoundingClientRect();
  if (r.top < area.top + EDGE || r.bottom > area.bottom - EDGE) {
    word.scrollIntoView({ behavior, block: "center" });
  }
}
