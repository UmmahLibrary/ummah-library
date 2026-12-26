// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { followAyah, followWord } from "./audio-follow";

/** A reading pane 600px tall holding one element at the given position. */
function inPane(top: number, height: number) {
  const pane = document.createElement("div");
  pane.style.overflowY = "auto";
  Object.defineProperty(pane, "scrollHeight", { value: 5000 });
  Object.defineProperty(pane, "clientHeight", { value: 600 });
  pane.getBoundingClientRect = () => ({ top: 100, bottom: 700 }) as DOMRect;
  const el = document.createElement("div");
  el.getBoundingClientRect = () => ({ top, height, bottom: top + height }) as DOMRect;
  el.scrollIntoView = vi.fn();
  pane.appendChild(el);
  document.body.appendChild(pane);
  return el;
}

beforeEach(() => {
  document.body.innerHTML = "";
  window.innerHeight = 800;
});

describe("followAyah", () => {
  it("centres an āyah that fits", () => {
    const el = inPane(200, 300);
    followAyah(el, "auto");
    expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "center" });
  });

  it("shows the start of an āyah too tall to fit", () => {
    const el = inPane(200, 900);
    followAyah(el, "auto");
    expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
  });
});

describe("followWord", () => {
  it("leaves the screen alone while the word is visible", () => {
    const word = inPane(300, 40);
    followWord(word, "auto");
    expect(word.scrollIntoView).not.toHaveBeenCalled();
  });

  it.each([
    ["above the pane", 60],
    ["below the pane", 690],
  ])("scrolls to a word %s", (_name, top) => {
    const word = inPane(top, 40);
    followWord(word, "auto");
    expect(word.scrollIntoView).toHaveBeenCalledWith({ behavior: "auto", block: "center" });
  });
});
