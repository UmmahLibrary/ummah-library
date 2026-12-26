import { useCallback, useEffect, useRef, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { followOffset } from "./follow-offset";

/** How long hand scrolling holds off following the recited word. */
const HOLD_MS = 4000;

interface Follow {
  list: { current: { scrollToIndex(params: object): void } | null };
  /** Key of the reciting āyah, and its row in the list (-1 when not listed). */
  playingKey: string | null;
  index: number;
  word: number;
  wordCount: number;
  animated: boolean;
}

/**
 * Keeps the recitation on screen in a verse list: each new āyah is brought into
 * view, and one taller than the screen is then scrolled word by word.
 */
export function useFollowRecitation(follow: Follow) {
  const { list, playingKey, index, word, wordCount, animated } = follow;
  const rows = useRef(new Map<string, number>());
  const texts = useRef(new Map<string, number>());
  const viewport = useRef(0);
  const last = useRef<{ key: string; offset: number | null } | null>(null);
  const draggedAt = useRef(0);
  // Bumped when the reciting row is measured, which can be after it started.
  const [measured, setMeasured] = useState(0);
  const playingRef = useRef(playingKey);
  playingRef.current = playingKey;

  useEffect(() => {
    if (!playingKey || index < 0) {
      last.current = null;
      return;
    }
    const newAyah = last.current?.key !== playingKey;
    const offset = followOffset({
      word,
      wordCount,
      textHeight: texts.current.get(playingKey) ?? 0,
      rowHeight: rows.current.get(playingKey) ?? 0,
      viewport: viewport.current,
    });
    if (!newAyah) {
      if (offset === null || Date.now() - draggedAt.current < HOLD_MS) return;
      const before = last.current?.offset;
      // A line or two of movement is not worth a scroll.
      if (before != null && Math.abs(offset - before) < viewport.current * 0.2) return;
    }
    last.current = { key: playingKey, offset };
    try {
      list.current?.scrollToIndex(
        offset === null
          ? { index, animated, viewPosition: 0.3 }
          : { index, animated, viewPosition: 0, viewOffset: -offset },
      );
    } catch {
      /* list not ready */
    }
  }, [list, playingKey, index, word, wordCount, animated, measured]);

  const onRowLayout = useCallback((key: string, height: number) => {
    if (rows.current.get(key) === height) return;
    rows.current.set(key, height);
    if (key === playingRef.current) setMeasured((m) => m + 1);
  }, []);
  const onTextLayout = useCallback((key: string, height: number) => {
    texts.current.set(key, height);
  }, []);
  const onListLayout = useCallback((e: LayoutChangeEvent) => {
    viewport.current = e.nativeEvent.layout.height;
  }, []);
  const onDrag = useCallback(() => {
    draggedAt.current = Date.now();
    // Wherever the reader went, the next word scrolls back from there.
    if (last.current) last.current = { ...last.current, offset: null };
  }, []);

  return { onRowLayout, onTextLayout, onListLayout, onDrag };
}
