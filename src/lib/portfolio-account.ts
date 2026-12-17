import { supabase } from "@/integrations/supabase/client";

import { isValidPin, normaliseCustomerPhone, PIN_LENGTH, SignInError } from "./customers";

/**
 * Signing yourself up for a portfolio, in an address space of its own.
 *
 * My Gold Portfolio is for everybody and not only for the people the shop has
 * written in its book (the owner settled that on 17 December), so there has to
 * be a way in that does not involve walking to the counter. This is it: a
 * mobile number and a six-digit PIN, the same two things the ledger sign-in
 * asks for. The account is opened by the portfolio-signup Edge Function, and
 * signed in to with Supabase Auth like any other.
 *
 * WHY THIS IS NOT customers.ts, and why the domain below is not that one's.
 * The ledger turns a number into <number>@customers.<the shop's domain> and the
 * shop's own server is the only thing that ever creates such an account. If
 * this form created them in the SAME space, a stranger could sign up with a
 * number that is not theirs and sit on the address that number's real owner is
 * later given at the counter -- and then one of two things happens, neither
 * acceptable: the shop's account creation fails for a customer standing in
 * front of it, or, if that code is ever made to reuse an existing Auth user,
 * the squatter is handed somebody else's debt. The ledger exists to stop
 * exactly that, so a self-made account is kept where it cannot reach it. The
 * two spaces never meet and nothing resolves one into the other.
 *
 * WHY THE SERVER OPENS THE ACCOUNT, and not supabase.auth.signUp() from here.
 * The domain below is only this file's choice. With Auth's public sign-up
 * open, anybody calling Auth directly chooses their own address, the ledger's
 * included, and nothing in this file is in the way. So the project's public
 * sign-up is switched off, and the account is made by a function that builds
 * the address itself and limits how often it will (supabase/functions/
 * portfolio-signup). That also confirms the account as it is made: Auth would
 * otherwise mail a confirmation link to a domain with no mailbox.
 *
 * WHAT THIS BUYS AND WHAT IT DOES NOT. The number is never verified -- there is
 * no code to a phone, because the shop has already decided against the second
 * WhatsApp number and the business verification that would need. So somebody
 * can sign up with a number they do not own. Nothing of the shop's sits behind
 * such an account: it can reach one portfolio, its own, and no ledger, no
 * balance and nobody else's rows (see the policies in the gold_portfolio
 * migration). The cost of the lie is borne by the liar, who has typed a number
 * they cannot be reached on. That is the whole reason this is acceptable here
 * and would not be in customers.ts.
 *
 * ONE PERSON, TWO ACCOUNTS, which is the real cost of separating the spaces. A
 * customer who already has a ledger sign-in and signs up here as well ends up
 * with two accounts and two portfolios, and sees different gold depending on
 * which one they used. It cannot be prevented from a browser: asking "does this
 * number already have a ledger account?" is the one question the sign-in form
 * must never answer, and a sign-up form that answered it would be the same
 * oracle wearing a different hat. So it is handled rather than prevented -- the
 * sign-up screen says plainly that anybody the shop has given a PIN to should
 * sign in instead, and a single login form tries the ledger address before this
 * one, so a person holding both always lands in the account with money behind
 * it.
 */
export const PORTFOLIO_EMAIL_DOMAIN = "portfolio.almadinajeweller.com";

export function portfolioEmail(normalisedPhone: string): string {
  return `${normalisedPhone}@${PORTFOLIO_EMAIL_DOMAIN}`;
}

/** What both functions below check before they spend a call on the network. */
function credentials(
  phone: string,
  pin: string,
): { phone: string; email: string; password: string } {
  const normalised = normaliseCustomerPhone(phone);
  if (!normalised) throw new SignInError("Mobile number theek nahi lag raha.");
  if (!isValidPin(pin)) throw new SignInError(`PIN ${PIN_LENGTH} hindson ka hona chahiye.`);

  return { phone: normalised, email: portfolioEmail(normalised), password: pin };
}

const TAKEN = "Is number ka account pehle se hai. Sign in karein.";
const TOO_MANY = "Bohat zyada koshishein. Thori dair baad dobara try karein.";

/**
 * The code the sign-up function answered with, read out of the error that
 * supabase-js wraps a non-2xx answer in. Null when there is none to read: the
 * request never arrived, or something other than the function answered.
 */
async function outcomeOf(error: unknown): Promise<string | null> {
  const response = (error as { context?: Response } | null)?.context;
  if (!response || typeof response.json !== "function") return null;

  try {
    const body = (await response.json()) as { code?: unknown };
    return typeof body?.code === "string" ? body.code : null;
  } catch {
    return null;
  }
}

/**
 * Opening an account, and signing in to it.
 *
 * Unlike the sign-in, this one DOES say when the number is already taken. A
 * sign-up form that refuses in the same words whether the PIN was weak or the
 * account exists is a form nobody can get past, and what it would be hiding is
 * only "this number uses the gold tracker" -- not a balance, not a holding, not
 * whether anybody banks here. The ledger's silence is about the shop's
 * customers; this space has none of them in it. The function limits how often
 * any one address can ask.
 *
 * Two steps, because the function only makes the account: it never holds a
 * session to hand back. The sign-in afterwards is the ordinary one, with the
 * same number and PIN, so what works here is exactly what will work next time.
 */
export async function signUpPortfolio(phone: string, pin: string): Promise<void> {
  const { phone: normalised, email, password } = credentials(phone, pin);

  const { error } = await supabase.functions.invoke("portfolio-signup", {
    body: { phone: normalised, pin: password },
  });

  if (error) {
    const outcome = await outcomeOf(error);
    if (outcome === "exists") throw new SignInError(TAKEN);
    if (outcome === "throttled") throw new SignInError(TOO_MANY);
    if (outcome === "busy") {
      throw new SignInError("Abhi bohat log account bana rahe hain. Thori dair baad try karein.");
    }
    throw new SignInError("Account nahi ban saka. Thori dair baad dobara try karein.");
  }

  /*
   * The account exists from here on, so a failure now must not read as "it did
   * not work, try again" -- trying again would be told the number is taken.
   * Sign in is the way forward, with the PIN they have just chosen.
   */
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) {
    throw new SignInError("Account ban gaya hai. Apne number aur PIN se sign in karein.");
  }
}

/**
 * Signing back in to one of these accounts.
 *
 * Here the ledger's rule applies again and every failure says the same thing:
 * on a sign-in form, "no such number" is a way of asking who else uses this.
 */
export async function signInPortfolio(phone: string, pin: string): Promise<void> {
  const { email, password } = credentials(phone, pin);

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (!error) return;

  if (/rate limit|too many/i.test(error.message)) throw new SignInError(TOO_MANY);

  throw new SignInError("Number ya PIN theek nahi.");
}
