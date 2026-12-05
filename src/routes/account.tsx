import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, Loader2, LogOut, Wallet } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { LedgerIcon } from "@/components/account/LedgerIcon";
import { FloatingWhatsApp } from "@/components/layout/FloatingWhatsApp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { ShareCardButton } from "@/components/ui/ShareCardButton";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";

import { useCustomerSession } from "@/hooks/use-customer-session";
import {
  LEDGER_KIND_INFO,
  PIN_LENGTH,
  accountHeadline,
  accountParts,
  balanceOf,
  balanceOfMetal,
  bookRowText,
  changePin,
  directionOf,
  fetchMyLedger,
  formatLedgerGrams,
  formatLedgerPKR,
  formatTola,
  isGoldKind,
  isMetalKind,
  isValidPin,
  ledgerSubjectOf,
  ledgerTotals,
  METAL_WORDS,
  metalStandingOf,
  signInCustomer,
  signOutCustomer,
  standingOf,
  type CustomerRecord,
  type LedgerEntry,
  type LedgerSubject,
  type Metal,
} from "@/lib/customers";
import { shareOnWhatsApp, statementFileName, statementShareMessage } from "@/lib/share";
import { renderStatementCard, renderStatementPdf } from "@/lib/share-card";
import { ledgerDay } from "@/lib/pkt";
import { SITE, whatsappLink } from "@/lib/site";
import { cn } from "@/lib/utils";
import { EnglishMain } from "@/components/page/EnglishMain";

export const Route = createFileRoute("/account")({
  head: () => ({
    meta: [
      { title: `My Account — ${SITE.name}` },
      {
        name: "description",
        content:
          "Sign in with your mobile number and PIN to see your purchases, payments and balance with Al-Madina Jewellers.",
      },
      // One customer's financial record. It must never appear in a search
      // result, and there is nothing here worth following links out of.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AccountPage,
});

/**
 * A customer's own page of the shop's book.
 *
 * Nothing on this screen can change a figure. Every entry is written at the
 * counter, in the admin panel, and the database refuses this page any write
 * whether or not it offers one — which was proven against the live database
 * rather than assumed. The one thing a customer can change here is their own
 * PIN, which goes to Supabase Auth and not to any table.
 *
 * Deliberately short on words. The shop's standing instruction is figures on
 * screens, not paragraphs explaining them: the balance, the two totals under
 * it, and the entries that make it up. Anything a customer disputes is a
 * conversation with the shop, so the only way out of this page is the WhatsApp
 * button that is already on every other one.
 */
function AccountPage() {
  const { status, customer, error, refresh } = useCustomerSession();

  return (
    <div className="min-h-screen bg-ivory">
      <AnnouncementBar />
      <Header />

      <EnglishMain className="band-y px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-3xl">
          {status === "loading" ? (
            <div className="space-y-4">
              <Skeleton className="h-40 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : status === "signed-out" ? (
            <SignIn onSignedIn={refresh} />
          ) : status === "no-ledger" ? (
            <NoLedger message={error} />
          ) : customer ? (
            <Ledger customer={customer} />
          ) : null}
        </div>
      </EnglishMain>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Signing in
// ---------------------------------------------------------------------------

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFault(null);
    try {
      await signInCustomer(phone, pin);
      onSignedIn();
    } catch (e) {
      setFault(e instanceof Error ? e.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h1 className="font-display text-3xl font-light tracking-wide text-primary">My Account</h1>
      <p className="mt-2 text-sm text-ink/70">Apna hisaab dekhein — liya, diya, sona aur chandi.</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-4">
        <div>
          <Label htmlFor="account-phone">Mobile number</Label>
          <Input
            id="account-phone"
            type="tel"
            inputMode="tel"
            autoComplete="username"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="0321 1234567"
            className="mt-1.5"
          />
        </div>

        <div>
          <Label htmlFor="account-pin">PIN</Label>
          <Input
            id="account-pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={PIN_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="nums mt-1.5 tracking-[0.3em]"
          />
        </div>

        {fault ? (
          <p role="alert" className="text-sm text-destructive">
            {fault}
          </p>
        ) : null}

        <Button type="submit" disabled={busy} className="w-full">
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Sign in
        </Button>
      </form>

      {/*
        Where an account comes from, which is the counter and not this page.
        There is no sign-up and no PIN reset by design: the shop confirms who
        somebody is in person, because the alternative in a town where names and
        numbers are public knowledge is a form that hands over a neighbour's
        ledger to whoever fills it in.
      */}
      <p className="mt-8 text-sm leading-relaxed text-warmgrey">
        Account dukaan se khulta hai. Agar PIN bhool gaye hain ya account nahi bana, dukaan par
        raabta karein —{" "}
        <a
          href={whatsappLink("Assalam o Alaikum, mujhe apne account ka PIN chahiye.")}
          className="font-medium text-gold-deep underline"
        >
          WhatsApp
        </a>{" "}
        ya <span className="nums">{SITE.whatsappDisplay}</span>.
      </p>
    </div>
  );
}

function NoLedger({ message }: { message: string | null }) {
  return (
    <div className="mx-auto max-w-md text-center">
      <h1 className="font-display text-2xl font-light tracking-wide text-primary">No account</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink/70">
        {message ?? "This sign-in has no customer account against it."}
      </p>
      <Button variant="outline" className="mt-6" onClick={() => void signOutCustomer()}>
        Sign out
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The book
// ---------------------------------------------------------------------------

/** The colour a row's figure and mark carry: what it did, at a glance. */
type RowTone = "owed" | "cleared" | "gold" | "silver";

function toneOf(entry: LedgerEntry): RowTone {
  if (isMetalKind(entry.kind)) return isGoldKind(entry.kind) ? "gold" : "silver";
  return directionOf(entry.kind) === 1 ? "owed" : "cleared";
}

const TONE: Record<RowTone, { chip: string; figure: string }> = {
  owed: { chip: "bg-rose/10 text-rose", figure: "text-rose" },
  cleared: { chip: "bg-settled-tint text-settled", figure: "text-settled" },
  gold: { chip: "bg-gold/15 text-gold-deep", figure: "text-gold-deep" },
  silver: { chip: "bg-warmgrey/10 text-warmgrey", figure: "text-ink" },
};

/** A row's picture (jewellery, cash, gold or silver) on a disc tinted by
 *  which way it moved the balance. */
function ToneMark({ tone, subject }: { tone: RowTone; subject: LedgerSubject }) {
  return (
    <span
      className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", TONE[tone].chip)}
      aria-hidden="true"
    >
      <LedgerIcon subject={subject} className="h-7 w-7" />
    </span>
  );
}

/** The light the balance is set in on the green card. Fixed values, not theme
 *  tokens: the card is the rate board's emerald in every theme. */
const ON_GREEN = {
  owes: "text-rate-ivory",
  credit: "text-[oklch(0.84_0.11_160)]",
  clear: "text-champagne/80",
  unknown: "text-champagne/80",
} as const;

const DOT = {
  owes: "bg-[oklch(0.74_0.13_15)]",
  credit: "bg-[oklch(0.78_0.12_160)]",
  clear: "bg-gold-light",
  unknown: "bg-champagne",
} as const;

/**
 * One of the balance card's three equal parts -- rupees, sona or chandi: its
 * picture, what it is, the figure, and one line under it. Three equal rows on
 * a phone, three equal columns once there is room.
 */
function BalancePart({
  subject,
  label,
  figure,
  figureClass,
  sub,
}: {
  subject: LedgerSubject;
  label: string;
  figure: React.ReactNode;
  figureClass: string;
  sub: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 md:flex-col md:items-start md:gap-4 md:p-5">
      <span
        className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-rate-ivory ring-1 ring-gold-light/60"
        aria-hidden="true"
      >
        <LedgerIcon subject={subject} className="h-8 w-8" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] leading-snug font-semibold tracking-[0.2em] text-champagne/70 uppercase md:flex md:min-h-[2.75em] md:items-end">
          {label}
        </p>
        <p
          className={cn(
            "nums mt-1 font-display text-3xl leading-tight font-light md:mt-2",
            figureClass,
          )}
        >
          {figure}
        </p>
        <p className="nums mt-0.5 text-xs text-champagne/70 md:mt-1 md:text-sm">{sub}</p>
      </div>
    </div>
  );
}

function Ledger({ customer }: { customer: CustomerRecord }) {
  const { data, isPending, error } = useQuery({
    queryKey: ["account", "ledger", customer.id],
    queryFn: fetchMyLedger,
  });

  const entries = data ?? [];
  const balance = balanceOf(entries);
  const standing = standingOf(balance);
  const totals = ledgerTotals(entries);
  /* Both metals, worked out the same way. The shop holds sona and chandi and a
   * page that showed only one would be telling half the truth. */
  const metals = (["gold", "silver"] as const).map((metal) => {
    const grams = balanceOfMetal(entries, metal);
    return { metal, grams, standing: metalStandingOf(grams, metal) };
  });
  const headline = accountHeadline(balance, metals);
  const parts = accountParts(headline);
  const gramsOf = (metal: Metal) => metals.find((m) => m.metal === metal)?.grams ?? 0;
  const metalLabel = (metal: Metal) => {
    const held = metalStandingOf(gramsOf(metal), metal);
    const word = METAL_WORDS[metal].urdu;
    return held === "held"
      ? `${word} dukaan ke paas`
      : held === "over"
        ? `${word} zyada nikla`
        : word;
  };

  const standingWords =
    standing === "owes"
      ? "Aap ke zimme"
      : standing === "credit"
        ? "Dukaan ke paas"
        : standing === "clear"
          ? "Hisaab barabar"
          : "Hisaab nahi parha ja saka — dukaan se raabta karein";

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-gold-deep">
            Mera hisaab
          </p>
          <h1 className="mt-1 font-display text-3xl font-light tracking-wide text-primary">
            {customer.name}
          </h1>
          <p className="nums mt-1 text-sm text-warmgrey">+{customer.phone}</p>
        </div>
        <div className="flex gap-2">
          <ChangePin />
          <Button variant="outline" onClick={() => void signOutCustomer()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </div>

      {/*
        The balance, which is what somebody opened this page for, on the rate
        board's emerald: three equal parts -- rupees, sona, chandi -- so each is
        read on its own and none looks like a conversion of another. Money goes
        first whenever any is owed either way; when the rupees are square and
        metal is held, the metal does.
      */}
      <section className="relative mt-8 overflow-hidden rounded-3xl bg-gradient-to-br from-rate-emerald via-rate-forest to-primary-deep p-6 text-rate-ivory shadow-[var(--shadow-lift)] sm:p-9">
        <div
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold-light to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -top-28 -right-20 h-72 w-72 rounded-full bg-[radial-gradient(circle,oklch(0.72_0.1_85/0.28),transparent_70%)]"
          aria-hidden="true"
        />
        {isPending ? (
          <p className="nums relative font-display text-5xl font-light text-champagne/60">—</p>
        ) : (
          <div className="relative grid auto-rows-fr gap-3 md:grid-cols-3">
            {parts.map((part) =>
              part === "money" ? (
                <BalancePart
                  key="money"
                  subject="cash"
                  label={standing === "credit" ? "Aap ka jama" : "Baqaya"}
                  figure={formatLedgerPKR(balance)}
                  figureClass={ON_GREEN[standing]}
                  sub={
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={cn("h-1.5 w-1.5 rounded-full", DOT[standing])}
                        aria-hidden="true"
                      />
                      {standingWords}
                    </span>
                  }
                />
              ) : (
                <BalancePart
                  key={part}
                  subject={part}
                  label={metalLabel(part)}
                  figure={
                    <>
                      {Math.abs(gramsOf(part)).toFixed(3)}
                      <span className="ml-1 text-lg text-champagne/70">g</span>
                    </>
                  }
                  figureClass={part === "gold" ? "text-gold-light" : "text-rate-ivory"}
                  sub={formatTola(gramsOf(part))}
                />
              ),
            )}
          </div>
        )}

        {!isPending && entries.length > 0 ? (
          <dl className="relative mt-8 grid grid-cols-2 gap-4 border-t border-white/10 pt-5">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-champagne/60">
                Kul liya
              </dt>
              <dd className="nums mt-1 flex items-center gap-2 font-display text-xl font-light text-rate-ivory sm:text-2xl">
                <span className={cn("h-1.5 w-1.5 rounded-full", DOT.owes)} aria-hidden="true" />
                {formatLedgerPKR(totals.owedAdded)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-[0.2em] text-champagne/60">
                Kul diya
              </dt>
              <dd className="nums mt-1 flex items-center gap-2 font-display text-xl font-light text-rate-ivory sm:text-2xl">
                <span className={cn("h-1.5 w-1.5 rounded-full", DOT.credit)} aria-hidden="true" />
                {formatLedgerPKR(totals.owedCleared)}
              </dd>
            </div>
          </dl>
        ) : null}
      </section>

      {/*
        Sending the statement on, which customers ask for at the counter and
        then lose. The link carries no recipient, so WhatsApp asks the customer
        who to send it to. Only offered once there is something to send. The
        picture and the document share the second line, as two halves: three
        buttons side by side need more than a 375px phone has.
      */}
      {!isPending && entries.length > 0 ? (
        <div className="mt-5 space-y-3">
          <Button variant="outline" asChild className="w-full border-gold/50 sm:w-auto">
            <a
              href={shareOnWhatsApp(statementShareMessage({ name: customer.name, entries }))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon className="h-4 w-4" />
              Statement bhejein
            </a>
          </Button>
          <div className="flex gap-3 [&>span]:flex-1">
            <ShareCardButton
              render={() => renderStatementCard({ name: customer.name, entries })}
              title={`Hisaab \u2014 ${customer.name}`}
              /* The caption carries no figures: they are all in the picture. */
              text={SITE.name}
              filename={statementFileName(customer.name, new Date(), "jpg")}
              className="w-full border border-gold/50 bg-transparent px-4 text-ink hover:bg-champagne/50"
            >
              JPG
            </ShareCardButton>
            <ShareCardButton
              render={() => renderStatementPdf({ name: customer.name, entries })}
              title={`Hisaab \u2014 ${customer.name}`}
              text={SITE.name}
              filename={statementFileName(customer.name, new Date(), "pdf")}
              noun="file"
              className="w-full border border-gold/50 bg-transparent px-4 text-ink hover:bg-champagne/50"
            >
              PDF
            </ShareCardButton>
          </div>
        </div>
      ) : null}

      <div className="mt-10 mb-3 flex items-center gap-3">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.25em] text-gold-deep">
          Hisaab
        </h2>
        <span
          className="h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent"
          aria-hidden="true"
        />
        {!isPending && entries.length > 0 ? (
          <span className="nums text-[11px] text-warmgrey">{entries.length}</span>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {(error as Error).message}
        </p>
      ) : isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : entries.length === 0 ? (
        <div className="rounded-2xl border border-gold/25 bg-card p-6 text-center">
          <Wallet className="mx-auto h-6 w-6 text-warmgrey" aria-hidden="true" />
          <p className="mt-3 text-sm text-warmgrey">Abhi koi entry nahi.</p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-gold/20 bg-card shadow-[var(--shadow-lift)]">
          {entries.map((entry) => {
            const tone = toneOf(entry);
            const up = directionOf(entry.kind) === 1;
            const row = bookRowText(entry, {
              kind: LEDGER_KIND_INFO[entry.kind].urdu,
              day: ledgerDay(entry.happened_on),
              piece: (value) => value,
              weight: formatLedgerGrams,
            });
            return (
              <li
                key={entry.id}
                className="flex items-center gap-3 border-b border-gold/10 px-4 py-3.5 last:border-b-0 sm:gap-4 sm:px-6"
              >
                <ToneMark tone={tone} subject={ledgerSubjectOf(entry.kind)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{row.title}</span>
                  <span className="nums block text-[11px] leading-snug tracking-wide text-warmgrey">
                    {row.detail}
                  </span>
                  {row.note ? (
                    <span className="nums mt-0.5 block text-[11px] leading-snug text-gold-deep/80">
                      {row.note}
                    </span>
                  ) : null}
                </span>
                <span className={cn("nums shrink-0 text-sm font-semibold", TONE[tone].figure)}>
                  {/* A metal kind moved metal and no money; printing "Rs. 0"
                      against it would be a figure that means nothing. */}
                  {isMetalKind(entry.kind)
                    ? `${up ? "−" : "+"} ${formatLedgerGrams(Number(entry.weight_g ?? 0))}`
                    : `${up ? "+" : "−"} ${formatLedgerPKR(Number(entry.amount_pkr))}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ChangePin() {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        PIN badlein
      </Button>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setFault(null);

    if (!isValidPin(pin)) {
      setFault(`PIN ${PIN_LENGTH} hindson ka hona chahiye.`);
      return;
    }
    if (pin !== again) {
      setFault("Dono PIN aik jaise nahi hain.");
      return;
    }

    setBusy(true);
    try {
      await changePin(pin);
      setDone(true);
      setPin("");
      setAgain("");
    } catch (e) {
      setFault(e instanceof Error ? e.message : "PIN tabdeel nahi hua.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="w-full max-w-xs rounded-xl border border-gold/25 bg-card p-4"
    >
      {done ? (
        <p role="status" className="text-sm font-medium text-settled">
          PIN tabdeel ho gaya.
        </p>
      ) : (
        <>
          <Label htmlFor="new-pin-1">Naya PIN</Label>
          <Input
            id="new-pin-1"
            type="password"
            inputMode="numeric"
            maxLength={PIN_LENGTH}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="nums mt-1.5 tracking-[0.3em]"
          />
          <Label htmlFor="new-pin-2" className="mt-3 block">
            Dobara
          </Label>
          <Input
            id="new-pin-2"
            type="password"
            inputMode="numeric"
            maxLength={PIN_LENGTH}
            value={again}
            onChange={(e) => setAgain(e.target.value.replace(/\D/g, ""))}
            className="nums mt-1.5 tracking-[0.3em]"
          />
          {fault ? (
            <p role="alert" className="mt-2 text-xs font-medium text-destructive">
              {fault}
            </p>
          ) : null}
          <div className="mt-4 flex gap-2">
            <Button type="submit" disabled={busy} className="flex-1">
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              Save
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Band
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
