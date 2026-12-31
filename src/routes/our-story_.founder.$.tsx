import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * The founder's page used to live here, and is linked and indexed here.
 *
 * It moved to an address that is his name. The old one stays as a permanent
 * redirect, for the same reasons as /gold-rate. The splat also catches the name
 * typed on the end of the old address, which would otherwise be a 404.
 */
export const Route = createFileRoute("/our-story_/founder/$")({
  beforeLoad: () => {
    throw redirect({ to: "/haji-ashraf-siddiqui", statusCode: 301 });
  },
});
