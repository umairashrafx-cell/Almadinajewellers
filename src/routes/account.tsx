import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { KeyRound, Loader2, LogOut, Wallet } from "lucide-react";

import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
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
  changePin,
  directionOf,
  fetchMyLedger,
  formatGoldWeight,
  formatLedgerPKR,
  formatTola,
  balanceOfMetal,
  isMetalKind,
  isValidPin,
  METAL_WORDS,
  metalStandingOf,
  ledgerTotals,
  balanceOf,
  signInCustomer,
  signOutCustomer,
  standingOf,
  type CustomerRecord,
} from "@/lib/customers";
import { shareOnWhatsApp, statementFileName, statementShareMessage } from "@/lib/share";
import { renderStatementCard, renderStatementPdf } from "@/lib/share-card";
import { dayName } from "@/lib/pkt";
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

/** The piece on an entry, short enough for the second line of a row. */
function pieceOf(entry: {
  gold_category: string | null;
  purity: string | null;
  weight_g: number | string | null;
}): string | null {
  const weight = entry.weight_g === null ? null : Number(entry.weight_g);
  const parts = [
    entry.gold_category,
    entry.purity,
    weight !== null && Number.isFinite(weight) && weight > 0 ? formatTola(weight) : null,
  ].filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(" \u00b7 ") : null;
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

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-light tracking-wide text-primary">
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

      {/* The balance, which is what somebody opened this page for. */}
      <div className="mt-8 overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-lift)]">
        <div className="h-1 bg-gradient-to-r from-gold via-champagne to-gold" aria-hidden="true" />
        <div className="p-6 sm:p-8">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
            {standing === "credit" ? "Aap ka jama" : "Baqaya"}
          </p>
          <p
            className={cn(
              "nums mt-2 font-display text-5xl font-light",
              standing === "owes" ? "text-primary" : null,
              standing === "credit" ? "text-settled" : null,
              standing === "clear" ? "text-warmgrey" : null,
            )}
          >
            {isPending ? "—" : formatLedgerPKR(balance)}
          </p>
          <p className="mt-2 text-sm font-medium text-ink/70">
            {isPending
              ? ""
              : standing === "owes"
                ? "Aap ke zimme"
                : standing === "credit"
                  ? "Dukaan ke paas"
                  : standing === "clear"
                    ? "Hisaab barabar"
                    : "Hisaab nahi parha ja saka — dukaan se raabta karein"}
          </p>

          {/*
            The metal the shop is holding, which is a second thing owed and not
            a conversion of the first. Shown only when there is some: a line
            reading "0.000 tola" on every cash customer's page is noise, and
            on a page this short noise is most of it. Two boxes side by side
            when the shop holds both, because adding sona to chandi is the one
            thing this page must never look like it is doing.
          */}
          {isPending ? null : (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {metals.map(({ metal, grams, standing }) =>
                standing === "none" ? null : (
                  <div
                    key={metal}
                    className={cn(
                      "rounded-xl border px-4 py-3",
                      metal === "gold"
                        ? "border-gold/30 bg-champagne/25"
                        : "border-warmgrey/25 bg-muted/40",
                    )}
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
                      {METAL_WORDS[metal].urdu}{" "}
                      {standing === "held" ? "dukaan ke paas" : "zyada nikla"}
                    </p>
                    <p
                      className={cn(
                        "nums mt-1 font-display text-2xl font-light",
                        metal === "gold" ? "text-gold-deep" : "text-ink",
                      )}
                    >
                      {formatGoldWeight(grams)}
                    </p>
                  </div>
                ),
              )}
            </div>
          )}

          {!isPending && entries.length > 0 ? (
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-gold/20 pt-5">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
                  Kul liya
                </dt>
                <dd className="nums mt-1 font-display text-2xl font-light text-primary">
                  {formatLedgerPKR(totals.owedAdded)}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
                  Kul diya
                </dt>
                <dd className="nums mt-1 font-display text-2xl font-light text-settled">
                  {formatLedgerPKR(totals.owedCleared)}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      </div>

      {/*
        Sending the statement on, which customers ask for at the counter and
        then lose. The link carries no recipient, so WhatsApp asks the customer
        who to send it to - usually themselves, or whoever in the family keeps
        the accounts. Only offered once there is something to send.
      */}
      {!isPending && entries.length > 0 ? (
        <div className="mt-4 space-y-3">
          <Button variant="outline" asChild>
            <a
              href={shareOnWhatsApp(statementShareMessage({ name: customer.name, entries }))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon className="h-4 w-4" />
              Statement bhejein
            </a>
          </Button>
          {/*
            The same statement as a picture and as a document, for the customer
            who wants to keep it or show it somewhere a chat message will not
            do. Both are drawn from the entries on this page.

            On their own line, sharing the width: all three side by side needs
            more than a 375px phone has, and three buttons that wrap look like
            a mistake where two deliberate halves do not. The arbitrary variant
            reaches the span ShareCardButton wraps itself in.
          */}
          <div className="flex gap-3 [&>span]:flex-1">
            <ShareCardButton
              render={() => renderStatementCard({ name: customer.name, entries })}
              title={`Hisaab \u2014 ${customer.name}`}
              /* The caption carries no figures: they are all in the picture. */
              text={SITE.name}
              /* Only the day goes into the name, so building it as the page
                 renders and stamping the statement itself when the button is
                 pressed cannot disagree - except across midnight. */
              filename={statementFileName(customer.name, new Date(), "jpg")}
              className="w-full border border-gold/60 bg-transparent px-4 text-ink hover:bg-champagne/50"
            >
              JPG
            </ShareCardButton>
            <ShareCardButton
              render={() => renderStatementPdf({ name: customer.name, entries })}
              title={`Hisaab \u2014 ${customer.name}`}
              text={SITE.name}
              filename={statementFileName(customer.name, new Date(), "pdf")}
              noun="file"
              className="w-full border border-gold/60 bg-transparent px-4 text-ink hover:bg-champagne/50"
            >
              PDF
            </ShareCardButton>
          </div>
        </div>
      ) : null}

      <h2 className="mt-10 mb-3 text-[11px] font-semibold uppercase tracking-widest text-warmgrey">
        Hisaab
      </h2>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {(error as Error).message}
        </p>
      ) : isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : entries.length === 0 ? (
        <div className="rounded-xl border border-gold/25 bg-card p-6 text-center">
          <Wallet className="mx-auto h-6 w-6 text-warmgrey" aria-hidden="true" />
          <p className="mt-3 text-sm text-warmgrey">Abhi koi entry nahi.</p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-gold/25 bg-card">
          {entries.map((entry) => {
            const up = directionOf(entry.kind) === 1;
            return (
              <li
                key={entry.id}
                className="flex items-center gap-3 border-b border-gold/15 px-4 py-3.5 last:border-b-0 sm:gap-4 sm:px-6"
              >
                <span className="nums w-20 shrink-0 text-[11px] text-warmgrey sm:w-24 sm:text-xs">
                  {dayName(entry.happened_on)}
                </span>
                {/*
                  The kind sits under the description, and stands in for it
                  when there is none. Not both at once: an entry the shop filed
                  without a line of its own would otherwise print "Riayat" above
                  "RIAYAT", which reads like a fault in the page.
                */}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">
                    {entry.description ?? LEDGER_KIND_INFO[entry.kind].urdu}
                  </span>
                  {entry.description || pieceOf(entry) ? (
                    <span className="block truncate text-[11px] uppercase tracking-wider text-warmgrey">
                      {[
                        entry.description ? LEDGER_KIND_INFO[entry.kind].urdu : null,
                        pieceOf(entry),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    "nums shrink-0 text-sm font-semibold",
                    up ? "text-primary" : "text-settled",
                  )}
                >
                  {/* A metal kind moved metal and no money; printing "Rs. 0"
                      against it would be a figure that means nothing. */}
                  {isMetalKind(entry.kind)
                    ? `${up ? "−" : "+"} ${formatTola(Number(entry.weight_g ?? 0))}`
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
