import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Theme } from "@astryxdesign/core/theme";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";

import "../astryx.css";

import { almadinaTheme } from "../lib/astryx-theme";
import { ASTRYX_URDU } from "../lib/astryx-urdu";
import { useT } from "../lib/strings";

/**
 * Astryx's theme and language, around one of the portfolio's own screens.
 *
 * The portfolio's inner screens -- the entry form, the whole book, one
 * entry, the changes -- are the app's only Astryx screens. Each is mounted
 * inside this and nothing else is, so Astryx's theme and stylesheet live
 * exactly as long as one of them is open, and only modules that are loaded
 * lazily import this file: the app's start never pays for Astryx.
 *
 * The theme (lib/astryx-theme.ts) points every colour back at the app's own
 * tokens, so these read as the app's screens while the controls are Astryx's.
 */
export function AstryxFrame({ children }: { children: ReactNode }) {
  const t = useT();
  const ur = t.lang === "ur";

  return (
    <InternationalizationProvider
      locale={ur ? "ur-PK" : "en-PK"}
      dir={ur ? "rtl" : "ltr"}
      overrides={{ "ur-PK": ASTRYX_URDU }}
    >
      <Theme theme={almadinaTheme}>{children}</Theme>
    </InternationalizationProvider>
  );
}

/** A screen's title, with the way back before it. Android's back button does
 *  the same thing, through the history entry the dashboard pushed. */
export function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  const t = useT();
  return (
    <HStack gap={2} vAlign="center">
      <IconButton
        label={t("pfe.back")}
        icon={<Icon icon={t.lang === "ur" ? ArrowRight : ArrowLeft} />}
        variant="ghost"
        onClick={onBack}
      />
      <Heading level={1} weight="normal">
        {title}
      </Heading>
    </HStack>
  );
}

/**
 * An optional prop, given only when there is a value for it. The project
 * builds with exactOptionalPropertyTypes, where `prop={undefined}` is not the
 * same as leaving the prop out, and Astryx's props are typed as the latter.
 */
export function given<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return value === undefined ? {} : ({ [key]: value } as { [P in K]?: V });
}
