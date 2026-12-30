import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

import heroMotion from "@/assets/video/hero-motion.mp4";
import heroMotionPoster from "@/assets/video/hero-motion-poster.webp";

/** Where the film is on screen at all: portrait screens, and wide landscape ones. */
const SHOWN = "(orientation: portrait), (min-width: 1280px)";

/** Connections the film is not worth 1.2 MB on. */
const SLOW = ["slow-2g", "2g", "3g"];

type Connection = {
  saveData?: boolean;
  effectiveType?: string;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
};

function connection(): Connection | undefined {
  return (navigator as Navigator & { connection?: Connection }).connection;
}

/**
 * Whether the film should be fetched at all on this connection.
 *
 * The file is 1.2 MB. On a phone on 3G that is most of a page's budget spent
 * on decoration, and the still frame says the same thing at 90 KB. Where the
 * browser does not report the connection — Safari does not — the film plays,
 * which is the behaviour the site has always had.
 */
function connectionAllows(): boolean {
  const c = connection();
  if (!c) return true;
  if (c.saveData === true) return false;
  return !SLOW.includes(c.effectiveType ?? "");
}

/**
 * The homepage film: eight seconds of a pendant set in close-up.
 *
 * It fills the hero's picture, whichever shape that is: the band above the
 * headline on an upright screen, the arch beside it on a wide one. On a
 * landscape screen too narrow to be worth 1.2 MB it is never downloaded and the
 * still frame under it is what shows.
 *
 * It costs nothing until it plays. The element is served with preload="none",
 * so the page arrives with a still image; the film is only fetched and started
 * once the browser confirms it is on screen, motion is welcome, the connection
 * can afford it and the visitor has not asked to save data. It pauses when
 * scrolled away, and a button pauses it outright — a film that loops for longer
 * than five seconds beside other content has to offer that.
 *
 * Decorative, so it is hidden from assistive technology.
 */
export function HeroMotion() {
  const video = useRef<HTMLVideoElement>(null);
  const userPaused = useRef(false);
  const sync = useRef<() => void>(() => {});
  const [live, setLive] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!v) return;

    const shown = window.matchMedia(SHOWN);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = true;

    const update = () => {
      const allowed = shown.matches && !calm.matches && connectionAllows();
      setLive(allowed);
      if (allowed && onScreen && !userPaused.current) {
        // Set here as a property, not only as an attribute: React does not
        // always serialise `muted`, and an unmuted video may not autoplay.
        v.muted = true;
        v.preload = "auto";
        void v.play().catch(() => setLive(false));
      } else {
        v.pause();
      }
    };
    sync.current = update;

    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            onScreen = entry?.isIntersecting ?? true;
            update();
          });
    observer?.observe(v);
    shown.addEventListener("change", update);
    calm.addEventListener("change", update);
    // A visitor who walks from wifi onto mobile data, or turns data saver on,
    // is reassessed rather than left playing.
    const conn = connection();
    conn?.addEventListener?.("change", update);
    update();

    return () => {
      observer?.disconnect();
      shown.removeEventListener("change", update);
      calm.removeEventListener("change", update);
      conn?.removeEventListener?.("change", update);
    };
  }, []);

  const toggle = () => {
    userPaused.current = !userPaused.current;
    setPaused(userPaused.current);
    sync.current();
  };

  return (
    <>
      <video
        ref={video}
        poster={heroMotionPoster}
        muted
        loop
        playsInline
        preload="none"
        disablePictureInPicture
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
      >
        <source src={heroMotion} type="video/mp4" />
      </video>

      {live ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={paused ? "Play the background film" : "Pause the background film"}
          className="absolute end-4 top-[calc(var(--header-h)+0.75rem)] z-10 grid h-11 w-11 place-items-center rounded-full border border-ivory/30 bg-primary-deep/50 text-ivory transition-colors hover:border-gold hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:end-6 landscape:bottom-6 landscape:top-auto"
        >
          {paused ? (
            <Play className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          )}
        </button>
      ) : null}
    </>
  );
}
