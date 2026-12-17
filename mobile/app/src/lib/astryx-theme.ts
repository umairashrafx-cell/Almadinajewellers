/**
 * The Astryx theme the portfolio entry form is drawn in.
 *
 * Built on Astryx's neutral theme, with every colour, face and corner that a
 * customer would notice pointed back at the app's own tokens. Nothing here is
 * a new colour: `var(--primary)` is the Madina green the rest of the app uses,
 * `var(--card)` its card, `var(--border)` its gold hairline. Pointing at the
 * variables rather than copying their values is what makes dark mode free --
 * index.css already swaps those variables under `.dark`, so the form follows
 * the app's own setting without a second palette to keep in step.
 *
 * The corners follow index.css: pill buttons, as AppButton draws them
 * (--radius-action), and the 10px field corner every input in the app has
 * (--radius-field).
 *
 * A runtime theme, injected when the form mounts and removed when it closes.
 * Astryx recommends building a theme for server-rendered pages, where a
 * runtime one would flash; the app renders in the WebView only, so there is no
 * first paint for it to miss.
 */

import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";

const PILL = "9999px";

export const almadinaTheme = defineTheme({
  name: "almadina",
  extends: neutralTheme,
  /*
   * The app's own faces, the same stacks as --font-sans and --font-display in
   * styles.css, with the Urdu face second so Urdu labels get it. Given here
   * rather than as --font-family-* tokens because the neutral theme generates
   * those from its own typography config, and that would win over a token.
   */
  typography: {
    body: { family: "Inter", fallbacks: '"AMJ Urdu", ui-sans-serif, system-ui, sans-serif' },
    heading: { family: "Cormorant Garamond", fallbacks: '"AMJ Urdu", Georgia, serif' },
  },
  tokens: {
    "--color-accent": "var(--primary)",
    "--color-on-accent": "var(--primary-foreground)",
    "--color-text-accent": "var(--gold-deep)",
    "--color-icon-accent": "var(--gold-deep)",

    "--color-background-body": "var(--background)",
    "--color-background-surface": "var(--card)",
    "--color-background-card": "var(--card)",
    "--color-background-popover": "var(--popover)",
    "--color-background-muted": "var(--muted)",

    "--color-text-primary": "var(--foreground)",
    "--color-text-secondary": "var(--muted-foreground)",
    "--color-icon-primary": "var(--foreground)",
    "--color-icon-secondary": "var(--muted-foreground)",

    "--color-border": "var(--border)",
    "--color-border-control": "var(--input)",

    "--color-error": "var(--destructive)",
    "--color-text-error": "var(--destructive)",
    "--color-success": "var(--success)",
    "--color-text-success": "var(--success)",
    "--color-warning": "var(--warning)",

    "--radius-inner": "6px",
    "--radius-element": "10px",
    "--radius-container": "18px",
  },
  components: {
    button: { base: { borderRadius: PILL } },
    "segmented-control": { base: { borderRadius: PILL } },
    "segmented-control-item": { base: { borderRadius: PILL } },
  },
});
