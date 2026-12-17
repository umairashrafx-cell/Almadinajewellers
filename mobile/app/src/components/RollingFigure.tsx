import { useEffect, useState } from "react";

/**
 * A figure whose digits roll into place, like the wheels of a counter.
 *
 * Each digit is a strip of 0 to 9 in a window one digit tall; the strip is
 * moved to the right digit, and moving it is the whole of the animation. On
 * arrival every wheel starts at 0 and rolls to its digit, the left-hand ones a
 * beat behind the right; when the figure changes (the zakat due, as somebody
 * types), only the wheels whose digit changed turn, from the old digit to the
 * new. Anything that is not a digit -- "Rs.", the commas, a space -- is set as
 * it is.
 *
 * The text a reader hears is the figure itself, once, in a visually hidden
 * span; the wheels are hidden from assistive technology, since a strip of ten
 * digits read aloud is noise. Somebody who has asked their phone for less
 * motion gets the figure in place from the first frame: no wheels at 0, no
 * roll (index.css also takes the transition away).
 *
 * The wheels are laid out left to right whatever the page's direction, which
 * is what an "Rs. 364,000" is in Urdu too; see .roll-face in index.css.
 */
const DIGITS = "0123456789";

function stillWanted(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function RollingFigure({ text, className }: { text: string; className?: string }) {
  /*
   * Not armed for the first frame, so the wheels are drawn at 0 and the
   * browser has something to roll from. Two frames rather than one: React may
   * commit and the browser paint in the same frame, and a transition needs a
   * painted "before" to start from.
   */
  const [armed, setArmed] = useState(stillWanted);

  useEffect(() => {
    if (armed) return undefined;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setArmed(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [armed]);

  const chars = Array.from(text);
  let digitIndex = 0;

  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="roll-face">
        {chars.map((char, index) => {
          /*
           * Keyed from the right-hand end, so a figure that gains a digit
           * (99,000 to 101,000) keeps its units wheel as the units wheel and
           * adds a new wheel on the left, rather than shifting every wheel by
           * one and rolling them all.
           */
          const key = chars.length - index;
          const digit = DIGITS.indexOf(char);

          if (digit < 0) {
            /* A space has to be a real character in a flex row, or it collapses. */
            return <span key={`c${key}`}>{char === " " ? " " : char}</span>;
          }

          const order = digitIndex;
          digitIndex += 1;
          const shown = armed ? digit : 0;

          return (
            <span key={`d${key}`} className="roll-digit">
              <span
                className="roll-strip"
                style={{
                  transform: `translateY(${-shown * 10}%)`,
                  transitionDelay: `${order * 45}ms`,
                }}
              >
                {Array.from(DIGITS, (wheel) => (
                  <span key={wheel}>{wheel}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
