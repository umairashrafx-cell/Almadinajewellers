import { Fingerprint, LockKeyhole } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { isValidPin, PIN_LENGTH } from "@/lib/customers";

import { checkFingerprint, confirmPin, fingerprintReady, openBook } from "../lib/fingerprint-lock";
import { useT, type AppKey } from "../lib/strings";
import { AppButton } from "./AppButton";

/**
 * The words of each locked screen. Mera hisaab speaks the ledger's Roman
 * Urdu and My Gold Portfolio plain English, as the rest of each screen does;
 * the Urdu is the same in both.
 */
const WORDS = {
  ledger: {
    title: "lock.title",
    prompt: "lock.prompt",
    usePin: "lock.usePin",
    fingerprint: "lock.fingerprint",
    orPin: "lock.orPin",
    open: "lock.open",
    opening: "lock.opening",
    notRecognised: "lock.notRecognised",
    lockedOut: "lock.lockedOut",
    unavailable: "lock.unavailable",
    wrongPin: "lock.wrongPin",
    tooMany: "lock.tooMany",
    failed: "acct.signInFailed",
  },
  portfolio: {
    title: "pfl.title",
    prompt: "pfl.prompt",
    usePin: "pfl.usePin",
    fingerprint: "pfl.fingerprint",
    orPin: "pfl.orPin",
    open: "pfl.open",
    opening: "pfl.opening",
    notRecognised: "pfl.notRecognised",
    lockedOut: "pfl.lockedOut",
    unavailable: "pfl.unavailable",
    wrongPin: "pfl.wrongPin",
    tooMany: "pfl.tooMany",
    failed: "pfl.failed",
  },
} as const satisfies Record<string, Record<string, AppKey>>;

/**
 * A screen behind the fingerprint lock (lib/fingerprint-lock.ts), shut:
 * Mera hisaab, or My Gold Portfolio, which opens on the same sign-in. One
 * lock covers both, so opening either opens the other.
 *
 * Android's prompt comes up by itself on arrival; the button brings it back,
 * and the PIN opens the screen without it.
 */
export function Locked({ screen }: { screen: keyof typeof WORDS }) {
  const words = WORDS[screen];
  const [ready, setReady] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const t = useT();

  const askFinger = useCallback(async () => {
    setFault(null);
    const answer = await checkFingerprint({ title: t(words.prompt), cancel: t(words.usePin) });
    if (answer === "ok") openBook();
    else if (answer === "locked-out") setFault(t(words.lockedOut));
    else if (answer === "unavailable") setFault(t(words.unavailable));
    else if (answer === "failed") setFault(t(words.notRecognised));
    // Cancelled: the customer chose the PIN, which is already on screen.
  }, [t, words]);

  useEffect(() => {
    let live = true;
    void fingerprintReady().then((can) => {
      if (!live) return;
      setReady(can);
      if (can) void askFinger();
      else setFault(t(words.unavailable));
    });
    return () => {
      live = false;
    };
    // Once, on arrival: a prompt that came back on every render would be a trap.
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidPin(pin)) {
      setFault(t(words.wrongPin));
      return;
    }
    setBusy(true);
    setFault(null);
    try {
      const answer = await confirmPin(pin);
      if (answer === "ok") openBook();
      else if (answer === "too-many") setFault(t(words.tooMany));
      else if (answer === "signed-out") setFault(t(words.failed));
      else setFault(t(words.wrongPin));
    } catch {
      setFault(t(words.failed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm text-center">
      <span className="gem-chip mx-auto grid h-14 w-14 place-items-center rounded-full">
        <LockKeyhole className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="mt-4 font-display text-2xl font-light tracking-wide text-primary">
        {t(words.title)}
      </h1>

      {ready ? (
        <AppButton className="mt-7" onClick={() => void askFinger()}>
          <Fingerprint className="h-5 w-5" aria-hidden />
          {t(words.fingerprint)}
        </AppButton>
      ) : null}

      <form onSubmit={submit} noValidate className="mt-7 space-y-3 text-start">
        <label htmlFor="app-lock-pin" className="block text-sm font-medium text-ink">
          {t(words.orPin)}
        </label>
        <input
          id="app-lock-pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={PIN_LENGTH}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className="nums h-12 w-full rounded-xl border border-gold/30 bg-white px-4 text-base tracking-[0.3em] text-ink focus-visible:border-gold focus-visible:outline-none"
        />

        {fault ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {fault}
          </p>
        ) : null}

        <AppButton type="submit" variant="quiet" disabled={busy}>
          {busy ? t(words.opening) : t(words.open)}
        </AppButton>
      </form>
    </div>
  );
}
