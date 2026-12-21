import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import { onNotificationTap } from "@/lib/push";

/**
 * Somewhere for a tapped notification to land, on every page of the website
 * inside the app, not just the one that offers rate alerts.
 *
 * Renders nothing, and in a browser it does nothing: onNotificationTap returns
 * at once outside the app. It sits in the root so a notification tapped while
 * the website is showing is caught, whichever page that is.
 *
 * The token's housekeeping used to be here too. The app's own half does it as
 * it launches (mobile/app/src/components/PushHousekeeping.tsx), and the app
 * never opens on the website, so lib/push.ts leaves it to that half.
 */
export function PushBridge() {
  const router = useRouter();

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;

    void onNotificationTap((path) => {
      void router.navigate({ to: path });
    }).then((remove) => {
      if (cancelled) remove();
      else stop = remove;
    });

    return () => {
      cancelled = true;
      stop?.();
    };
  }, [router]);

  return null;
}
