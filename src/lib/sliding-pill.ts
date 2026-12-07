import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * A layout effect in the browser, an ordinary one on the server.
 *
 * The measurement has to happen before the browser paints, or the lozenge is
 * seen in the wrong place on its way to the right one. But the website
 * renders this on the server as well, where React warns that a layout effect
 * does nothing — and it is right: there is no layout to read. Neither effect
 * runs there, so the server sends the control with no lozenge at all and the
 * browser places it on the first paint after hydration.
 */
const useMeasureEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Where the lozenge has to be, in pixels from the rail's left edge. */
export type PillBox = { x: number; w: number };

/**
 * One lozenge, moved to whichever choice is lit.
 *
 * Five controls across the app and the website are a row of choices with the
 * current one marked: the bar at the bottom of the app's screen, the two
 * boards on its rate screen, the categories in its shop, and the units on the
 * markets board — which the website draws too. Every one of them used to mark
 * its choice by switching a background on and off, and the switch is the
 * thing worth replacing: a thumb that has just hit a tab watches the lozenge
 * travel to it, which is a different kind of answer from noticing afterwards
 * that something has changed colour.
 *
 * It lives here, beside the rest of the code the two share, rather than in
 * the app: the app reads this folder through the same `@/lib` alias the
 * website does.
 *
 * Travel needs one element that moves, and one element that moves needs to be
 * told where to go, which is measuring: the lit cell's box against the rail's
 * box. That measurement was written once for the bottom bar and is the same
 * measurement every time, so it lives here rather than four times over.
 *
 * `mark` is whatever makes the answer different -- the current choice, and
 * the language, which turns the row around. The effect re-reads when it
 * changes, and a `ResizeObserver` covers the rest: a rotation, the on-screen
 * keyboard shrinking the viewport, a label that arrives late.
 *
 * Null when nothing in the rail is lit, which is a real state and not a bug:
 * the bottom bar shows no lozenge at all on the screens that come out of the
 * drawer, because none of its five is where you are standing.
 */
export function useSlidingPill<T extends HTMLElement = HTMLDivElement>(mark: string) {
  const railRef = useRef<T | null>(null);
  const [pill, setPill] = useState<PillBox | null>(null);

  useMeasureEffect(() => {
    const rail = railRef.current;
    if (!rail) return undefined;

    const place = () => {
      const cell = rail.querySelector<HTMLElement>('[data-here="true"]');
      if (!cell) {
        setPill(null);
        return;
      }

      /*
       * A plain difference, which it can be because a rail's lit edge is an
       * outline rather than a border -- see `glass-rail` and `glass-seg` in
       * the app's index.css, `rate-seg` in the website's styles.css. A
       * border would put the lozenge's own origin a pixel inside the box
       * these two rects are measured from, and the lozenge a pixel off its
       * label.
       */
      const cellBox = cell.getBoundingClientRect();
      const railBox = rail.getBoundingClientRect();
      setPill({ x: cellBox.left - railBox.left, w: cellBox.width });
    };

    place();

    /*
     * The cells as well as the rail. Where the cells are equal fractions of
     * the rail they change when it changes -- but that is not true of the
     * shop's categories, whose widths are their words, and a cell that moves
     * without the rail moving is a lozenge left behind under the wrong label.
     */
    const watch = new ResizeObserver(place);
    watch.observe(rail);
    for (const cell of rail.querySelectorAll("button")) watch.observe(cell);
    return () => watch.disconnect();
  }, [mark]);

  return {
    railRef,
    pill,
    /**
     * Ready to hand to the lozenge. `translate` and not `left`, so the
     * journey is the compositor's and not the layout engine's; physical in
     * both directions, because `x` is measured from the left edge in both.
     */
    pillStyle: pill ? { transform: `translateX(${pill.x}px)`, width: `${pill.w}px` } : undefined,
  };
}
