import { ConciergeBell, Hammer, Tag, Wrench } from "lucide-react";
import type { ComponentType } from "react";

/**
 * The icon for each service, in one place.
 *
 * Not in src/lib/services.ts, which is read by a plain-node test and is kept
 * free of components; not in either of the two files that draw the services,
 * because it was in both of them for a while and that is exactly how a fourth
 * service ends up wearing one icon in the header menu and another on the
 * page. Keyed by path, so it is the same key the list itself is built on.
 */
export type ServiceIcon = ComponentType<{ className?: string; strokeWidth?: number }>;

export const SERVICE_ICONS: Record<string, ServiceIcon> = {
  "/sell-your-gold": Tag,
  "/custom-order": Hammer,
  "/repair": Wrench,
};

/** What a service with no icon of its own gets, and the Services pill itself. */
export const SERVICE_FALLBACK_ICON: ServiceIcon = ConciergeBell;

export function serviceIcon(path: string): ServiceIcon {
  return SERVICE_ICONS[path] ?? SERVICE_FALLBACK_ICON;
}
