import { Check, ChevronDown, Loader2, Phone } from "lucide-react";
import { useState, type ReactNode } from "react";

import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import {
  CONTACT_SUBJECTS,
  contactEnquirySchema,
  submitContactEnquiry,
  type ContactEnquiry,
} from "@/lib/enquiries";
import { ltr } from "@/lib/i18n";
import { SITE, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";

import { AppButton, AppLink } from "../components/AppButton";
import { label, pageCopy, problem } from "@/lib/strings/page-copy";

import { useT } from "../lib/strings";

/**
 * Reaching the shop, in the app.
 *
 * WhatsApp first and the form second, which is the order the website puts
 * them in and the order the shop actually works in: a message is answered in
 * minutes, a form is a callback. Both are here because they answer different
 * questions — "is this in stock" wants a reply now, "please call me about a
 * bridal set" wants somebody to ring at a sensible hour.
 *
 * The form is the website's own: the same `contactEnquirySchema`, the same
 * `submitContactEnquiry`, the same `enquiries` table and the same subjects.
 * Nothing new is written and no new column is needed — an enquiry sent from
 * the app arrives in the shop's list indistinguishable from one sent from the
 * website, which is the point.
 *
 * Deliberately not here: the address, the hours and the map. Those are the
 * Our Store screen, one tap away in the same drawer, and a second copy of a
 * shop's opening hours is a second thing to get wrong at Eid.
 */
export function ContactScreen({ showStore }: { showStore: () => void }) {
  const t = useT();
  return (
    <div className="px-4 pt-5 pb-10">
      <header>
        <p className="text-[10px] font-semibold tracking-[0.3em] text-gold-deep uppercase">
          {t("contact.eyebrow")}
        </p>
        <h1 className="font-display mt-2.5 text-2xl leading-tight text-primary">
          {t("contact.title")}
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-warmgrey">{t("contact.lead")}</p>
      </header>

      <Channels />
      <Form />
      <Questions />

      <button
        type="button"
        onClick={showStore}
        className="mt-6 w-full text-center text-xs font-semibold tracking-wide text-gold-deep uppercase"
      >
        {t("contact.addressHours")}
      </button>
    </div>
  );
}

/** The two that reach a person now. */
function Channels() {
  const t = useT();
  return (
    <section className="mt-6 space-y-2.5">
      <AppLink
        href={whatsappLink(t("wa.question"))}
        className="bg-[#25D366] text-white"
        variant="quiet"
      >
        <WhatsAppIcon className="h-4 w-4" aria-hidden />
        {/* An isolate, or "+92 54 …" reads "… 54 92+" inside the Urdu label. */}
        {t("contact.whatsapp", {
          number: t.lang === "ur" ? ltr(SITE.whatsappDisplay) : SITE.whatsappDisplay,
        })}
      </AppLink>

      {/*
        Both numbers, because the shop publishes both and a customer whose
        first call rings out should not have to go looking for the second.
      */}
      {SITE.phones.map((number) => (
        <AppLink key={number} href={`tel:${number.replace(/\s+/g, "")}`} variant="quiet">
          <Phone className="h-4 w-4 text-gold-deep" aria-hidden />
          <span className="nums" dir="ltr">
            {number}
          </span>
        </AppLink>
      ))}
    </section>
  );
}

const field =
  "mt-2 w-full rounded-xl border border-gold/25 bg-white px-4 py-3 text-sm text-ink outline-none transition-colors focus:border-gold";

function Field({
  label,
  htmlFor,
  problem,
  note,
  children,
}: {
  label: string;
  htmlFor: string;
  problem?: string | undefined;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="mt-5 first:mt-0">
      <label
        htmlFor={htmlFor}
        className="text-[10px] font-semibold tracking-[0.18em] text-warmgrey uppercase"
      >
        {label}
      </label>
      {children}
      {problem ? (
        <p className="mt-1.5 text-xs font-medium text-destructive">{problem}</p>
      ) : note ? (
        <p className="mt-1.5 text-[11px] text-warmgrey">{note}</p>
      ) : null}
    </div>
  );
}

type Fields = { name: string; phone: string; email: string; subject: string; message: string };

const EMPTY: Fields = { name: "", phone: "", email: "", subject: "", message: "" };

/**
 * The callback form.
 *
 * Validated by the website's own schema rather than by rules written here, so
 * a number the website would reject cannot be accepted by the app and land in
 * the shop's list as a lead nobody can ring. Errors are shown against the
 * field they belong to and cleared as soon as that field is touched.
 */
function Form() {
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [problems, setProblems] = useState<Partial<Record<keyof Fields, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const t = useT();

  function set<K extends keyof Fields>(key: K, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    setProblems((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (sending) return;

    setFailure(null);
    const parsed = contactEnquirySchema.safeParse(fields);

    if (!parsed.success) {
      const found: Partial<Record<keyof Fields, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Fields | undefined;
        if (key && !found[key]) found[key] = problem(issue.message, t.lang);
      }
      setProblems(found);
      return;
    }

    setSending(true);
    try {
      await submitContactEnquiry(parsed.data satisfies ContactEnquiry);
      setSent(true);
    } catch (error) {
      setFailure(error instanceof Error ? problem(error.message, t.lang) : t("contact.failed"));
    } finally {
      setSending(false);
    }
  }

  if (sent) {
    return (
      <section className="card-lift mt-6 rounded-xl border border-gold/15 bg-white p-5 text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-champagne/60">
          <Check className="h-5 w-5 text-primary" aria-hidden />
        </span>
        <h2 className="font-display mt-3 text-lg text-primary">{t("contact.sentTitle")}</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-warmgrey">{t("contact.sentBody")}</p>
      </section>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <section className="card-lift mt-6 rounded-xl border border-gold/15 bg-ivory p-5">
        <h2 className="font-display mb-4 text-lg text-primary">{t("contact.formTitle")}</h2>

        <Field label={t("contact.name")} htmlFor="contact-name" problem={problems.name}>
          <input
            id="contact-name"
            value={fields.name}
            onChange={(e) => set("name", e.target.value)}
            autoComplete="name"
            className={field}
          />
        </Field>

        <Field label={t("contact.phone")} htmlFor="contact-phone" problem={problems.phone}>
          <input
            id="contact-phone"
            value={fields.phone}
            onChange={(e) => set("phone", e.target.value)}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className={cn(field, "nums")}
          />
        </Field>

        <Field
          label={t("contact.email")}
          htmlFor="contact-email"
          problem={problems.email}
          note={t("contact.emailNote")}
        >
          <input
            id="contact-email"
            value={fields.email}
            onChange={(e) => set("email", e.target.value)}
            type="email"
            inputMode="email"
            autoComplete="email"
            className={field}
          />
        </Field>

        <Field label={t("contact.subject")} htmlFor="contact-subject" problem={problems.subject}>
          <select
            id="contact-subject"
            value={fields.subject}
            onChange={(e) => set("subject", e.target.value)}
            className={field}
          >
            <option value="">{t("contact.notSure")}</option>
            {CONTACT_SUBJECTS.map((subject) => (
              <option key={subject} value={subject}>
                {label(subject, t.lang)}
              </option>
            ))}
          </select>
        </Field>

        <Field label={t("contact.message")} htmlFor="contact-message" problem={problems.message}>
          <textarea
            id="contact-message"
            value={fields.message}
            onChange={(e) => set("message", e.target.value)}
            rows={4}
            className={cn(field, "resize-none")}
          />
        </Field>
      </section>

      {failure ? (
        <p role="alert" className="mt-5 text-sm font-medium text-destructive">
          {failure}
        </p>
      ) : null}

      <AppButton type="submit" disabled={sending} className="mt-6">
        {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
        {sending ? t("contact.sending") : t("contact.send")}
      </AppButton>

      <p className="mt-4 text-[11px] leading-relaxed text-warmgrey">
        {t("contact.nothingCharged")}
      </p>
    </form>
  );
}

/** One open at a time, as on the sell screen. */
function Questions() {
  const [open, setOpen] = useState<string | null>(null);
  const t = useT();
  const { contactFaqs } = pageCopy(t.lang);

  return (
    <section className="mt-9">
      <h2 className="font-display text-lg text-primary">{t("contact.faqs")}</h2>

      <ul className="mt-4 divide-y divide-gold/15 overflow-hidden rounded-xl border border-gold/15 bg-white">
        {contactFaqs.map((faq, index) => {
          const isOpen = open === faq.q;
          const panelId = `contact-faq-${index}`;

          return (
            <li key={faq.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen((current) => (current === faq.q ? null : faq.q))}
                className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-start active:bg-champagne/30"
              >
                <span className="text-[13px] leading-snug font-medium text-ink">{faq.q}</span>
                <ChevronDown
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0 text-warmgrey transition-transform",
                    isOpen && "rotate-180",
                  )}
                  aria-hidden
                />
              </button>

              {isOpen ? (
                <p id={panelId} className="px-4 pb-4 text-[13px] leading-relaxed text-warmgrey">
                  {faq.a}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
