import { Phone, Share2, UserRoundPlus } from "lucide-react";
import { useState } from "react";

import { cardMessage } from "@/lib/share";
import { PEOPLE, SITE, type Person } from "@/lib/site";

import bilalCard from "../../../../public/cards/bilal-ashraf.jpg";
import umairCard from "../../../../public/cards/umair-ashraf.jpg";

import { saveContact } from "../lib/contacts";
import { shareImage } from "../lib/share";
import { useT } from "../lib/strings";
import { AppButton, AppLink } from "./AppButton";

/**
 * The website's own pictures of the two cards, so the card on this screen, the
 * card that is sent and the card behind a shared link are one and the same.
 */
const PICTURES: Record<Person["slug"], string> = {
  "bilal-ashraf": bilalCard,
  "umair-ashraf": umairCard,
};

/** Who answers each of the shop's mobiles, as the card they would hand over. */
export function VisitingCards() {
  return (
    <div className="grid gap-7">
      {PEOPLE.map((person) => (
        <VisitingCard key={person.slug} person={person} />
      ))}
    </div>
  );
}

function VisitingCard({ person }: { person: Person }) {
  const t = useT();
  const [sending, setSending] = useState(false);
  const [fault, setFault] = useState<string | null>(null);

  const name = t.lang === "ur" ? person.nameUr : person.name;
  const button = "min-h-11 gap-2 px-2 py-2.5 text-[13px]";
  const icon = "h-4 w-4 shrink-0 text-gold-deep";

  async function send() {
    setSending(true);
    setFault(null);
    try {
      const picture = await fetch(PICTURES[person.slug]);
      await shareImage({
        blob: await picture.blob(),
        filename: `${person.slug}.jpg`,
        title: person.name,
        text: cardMessage(person),
      });
    } catch {
      setFault(t("card.sendFailed"));
    } finally {
      setSending(false);
    }
  }

  async function save() {
    setFault(null);
    try {
      await saveContact(person);
    } catch {
      setFault(t("card.saveFailed"));
    }
  }

  return (
    <article aria-label={name}>
      <img
        src={PICTURES[person.slug]}
        alt={`${name}, ${SITE.name}, ${person.phone}`}
        width={2400}
        height={1260}
        className="card-lift w-full rounded-2xl"
      />

      {/* The last is the longest label in both languages, so it has the room. */}
      <div className="mt-3 grid grid-cols-[1fr_1fr_1.5fr] gap-2">
        <AppLink
          variant="quiet"
          className={button}
          href={`tel:${person.phone.replace(/\s/g, "")}`}
          aria-label={t("card.callName", { name })}
        >
          <Phone className={icon} aria-hidden />
          {t("card.call")}
        </AppLink>
        <AppButton
          variant="quiet"
          className={button}
          disabled={sending}
          onClick={() => void send()}
          aria-label={t("card.shareName", { name })}
        >
          <Share2 className={icon} aria-hidden />
          {t("card.share")}
        </AppButton>
        <AppButton
          variant="quiet"
          className={button}
          onClick={() => void save()}
          aria-label={t("card.saveName", { name })}
        >
          <UserRoundPlus className={icon} aria-hidden />
          {t("card.save")}
        </AppButton>
      </div>

      {fault ? (
        <p role="alert" className="mt-2 text-center text-xs font-medium text-destructive">
          {fault}
        </p>
      ) : null}
    </article>
  );
}
