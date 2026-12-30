import { cn } from "@/lib/utils";

/**
 * A piece of the page that is on its way, in the shape it will arrive in.
 * Hidden from assistive technology: the region around it says it is busy.
 */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("skeleton rounded-md", className)} {...props} />;
}

export { Skeleton };
