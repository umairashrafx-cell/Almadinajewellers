import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { SITE } from "@/lib/site";
import { useT } from "@/lib/strings/site";

/** The strip above the header: one promise, and the two ways to reach us. */
export function AnnouncementBar() {
  const t = useT();
  return (
    <div className="bg-primary-deep text-champagne/85">
      <div className="mx-auto flex min-h-9 max-w-7xl items-center justify-center gap-x-4 px-4 py-1.5 text-xs sm:justify-between sm:px-6 sm:text-[13px] lg:px-8">
        <p>{t.lang === "ur" ? t("bar.announcement") : SITE.announcement}</p>
        {/* From a tablet up. On a phone the strip is one line long, and both of
            these are in the menu, with WhatsApp at the foot of the screen. */}
        <div className="hidden shrink-0 items-center gap-6 sm:flex">
          <a
            href={SITE.playStore}
            target="_blank"
            rel="noopener noreferrer"
            className="hide-in-app tap-44 transition-colors hover:text-gold"
          >
            {t("nav.getApp")}
          </a>
          {/* tap-44: the target reaches out to 44px and the strip stays thin. */}
          <a
            href={`https://wa.me/${SITE.whatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp ${SITE.whatsappDisplay}`}
            className="tap-44 nums inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-ivory transition-colors hover:text-gold"
          >
            <WhatsAppIcon className="h-3.5 w-3.5 text-gold" />
            <bdi>{SITE.whatsappDisplay}</bdi>
          </a>
        </div>
      </div>
    </div>
  );
}
