/**
 * Where to scroll so the words being recited stay on screen (pure, so it is
 * tested without a device). A row that fits is placed by the list as before;
 * a taller one is scrolled into, in step with the recitation.
 */
export function followOffset(input: {
  /** 0-based word being recited, or -1 before the first word timing. */
  word: number;
  wordCount: number;
  /** Height of the Arabic text at the top of the row. */
  textHeight: number;
  rowHeight: number;
  /** Visible height of the list. */
  viewport: number;
}): number | null {
  const { word, wordCount, textHeight, rowHeight, viewport } = input;
  if (viewport <= 0 || rowHeight <= viewport * 0.8) return null;
  const fraction = word < 0 || wordCount <= 0 ? 0 : (word + 0.5) / wordCount;
  // Keep the recited line a little above the middle, and never scroll past the row.
  const target = fraction * textHeight - viewport * 0.4;
  return Math.round(Math.min(Math.max(0, target), rowHeight - viewport));
}
