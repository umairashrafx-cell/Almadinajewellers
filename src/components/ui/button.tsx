import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/*
 * The house button. One shape, one height, one way of carrying an icon.
 *
 * It used to be four buttons wearing four shapes. A row in the customer panel
 * held a 2px corner beside a 6px one beside an 8px one, a button that shrank
 * on a desktop next to one that did not, and UPPERCASE beside sentence case --
 * five controls that did the same kind of thing and agreed on nothing. A shop
 * phone reads that as five unrelated features.
 *
 * So: a pill, forty-four pixels tall at every width, because a thumb on a
 * counter is the smallest target this has to serve and a desktop mouse is
 * never worse off for a larger one. Sentence case throughout -- the wide-tracked
 * capitals belong to the shopfront's own gold buttons, which keep them.
 *
 * The depth is borrowed from the storefront: the lift, the press, and a shadow
 * that answers the cursor. The sheen is not; a rate published forty times a
 * month does not want a light show every click.
 */
const buttonVariants = cva(
  "btn-surface inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-full text-sm font-medium cursor-pointer hover:-translate-y-px active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90 hover:shadow-md active:shadow-inner",
        destructive:
          "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90 hover:shadow-md active:shadow-inner",
        outline:
          "border border-gold/45 bg-ivory/70 text-ink shadow-sm hover:border-gold hover:bg-champagne/45 hover:shadow-md active:shadow-inner",
        danger:
          "border border-destructive/35 bg-ivory/70 text-destructive shadow-sm hover:border-destructive/60 hover:bg-destructive/5 hover:shadow-md active:shadow-inner",
        secondary:
          "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80 hover:shadow-md active:shadow-inner",
        settled:
          "bg-settled text-ivory shadow-sm hover:bg-settled/90 hover:shadow-md active:shadow-inner",
        ghost: "hover:bg-champagne/45 hover:text-ink",
        link: "text-primary underline-offset-4 hover:underline hover:translate-y-0 active:translate-y-0",
      },
      size: {
        /* One size. A button is forty-four pixels tall wherever it appears. */
        default: "h-11 px-5",
        icon: "h-11 w-11 px-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

/*
 * The ring an icon sits in.
 *
 * Every icon on a button wears the same twenty-eight pixel circle, so a key, a
 * WhatsApp mark and a picture glyph read as the same part of the same control
 * rather than three sizes of three things. The tint is the only thing that
 * varies, and it varies by what the button does: gold for the shop's own
 * actions, green for a message going out, red for something that cannot be
 * undone. That is the colour doing work, not decoration.
 *
 * The negative inline-start margin pulls it towards the pill's edge so the
 * circle does not sit marooned in the padding. It is a logical margin, so Urdu
 * gets it on the other side without being told.
 */
const TONES = {
  gold: "bg-gold/18 text-gold-deep ring-gold/35",
  onDark: "bg-gold/30 text-[oklch(0.88_0.08_85)] ring-gold/55",
  onGold: "bg-primary/12 text-primary ring-primary/25",
  whatsapp:
    "bg-[oklch(0.78_0.17_150/0.2)] text-[oklch(0.5_0.14_152)] ring-[oklch(0.7_0.17_150/0.4)]",
  facebook:
    "bg-[oklch(0.62_0.19_258/0.16)] text-[oklch(0.5_0.19_259)] ring-[oklch(0.62_0.19_258/0.35)]",
  danger: "bg-destructive/12 text-destructive ring-destructive/30",
  settled: "bg-settled/18 text-settled ring-settled/35",
  ivory: "bg-ivory/20 text-ivory ring-ivory/40",
} as const;

export type ButtonIconTone = keyof typeof TONES;

export function ButtonIcon({
  tone = "gold",
  className,
  children,
}: {
  tone?: ButtonIconTone;
  className?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "-ms-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ring-1 [&_svg]:h-4 [&_svg]:w-4",
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
