import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import { fetchMyCustomer, type CustomerRecord } from "@/lib/customers";

export type CustomerStatus = "loading" | "signed-out" | "no-ledger" | "ready";

export type CustomerSession = {
  status: CustomerStatus;
  customer: CustomerRecord | null;
  /** Set when the lookup itself failed, e.g. the migration is not applied. */
  error: string | null;
  refresh: () => void;
};

/**
 * Who is signed in, and which ledger is theirs?
 *
 * Shared by the website's /account route and the app's Account screen, which is
 * why it answers in four states rather than two:
 *
 *   signed-out  nobody has a session
 *   no-ledger   somebody has a session but no customer row answers for it —
 *               which is what an administrator signing in here looks like, and
 *               what a closed account looks like
 *   ready       a customer, with their record
 *
 * The distinction matters because "signed in" and "has a ledger" are genuinely
 * different questions, and the second one is answered by row-level security
 * rather than by anything this bundle could be edited to claim. A customer row
 * comes back only when customers.auth_user_id matches the session's user.
 *
 * Resolution is deliberately client-side: the session lives in localStorage, so
 * the server render is always "loading" and the real state appears on
 * hydration. The same arrangement as useAdminSession.
 */
export function useCustomerSession(): CustomerSession {
  const [status, setStatus] = useState<CustomerStatus>("loading");
  const [customer, setCustomer] = useState<CustomerRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  /*
   * Whether this has ever finished deciding who somebody is.
   *
   * Only the first answer shows the loading screen. Supabase refreshes the
   * token when a tab comes back to the front and that arrives here as an auth
   * event; dropping to "loading" would swap the ledger for a spinner every
   * time somebody switched away and back. The re-check still runs.
   */
  const resolvedOnce = useRef(false);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;

    async function resolve(session: Session | null) {
      if (cancelled) return;

      if (!session) {
        setCustomer(null);
        setError(null);
        setStatus("signed-out");
        resolvedOnce.current = true;
        return;
      }

      try {
        const record = await fetchMyCustomer(session.user.id);
        if (cancelled) return;
        setCustomer(record);
        setError(null);
        setStatus(record ? "ready" : "no-ledger");
      } catch (e) {
        if (cancelled) return;
        setCustomer(null);
        setError(e instanceof Error ? e.message : "Could not read this account.");
        setStatus("no-ledger");
      }

      resolvedOnce.current = true;
    }

    void supabase.auth.getSession().then(({ data }) => resolve(data.session));

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!resolvedOnce.current) setStatus("loading");
      void resolve(session);
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, [nonce]);

  return { status, customer, error, refresh };
}
