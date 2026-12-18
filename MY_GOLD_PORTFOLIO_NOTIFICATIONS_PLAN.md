# My Gold Portfolio — the two personal notifications

Written as a plan for the owner to approve. **The owner said build it now (18
December), and it is built in the same pull request**: the migration
`20261219090000_portfolio_notifications.sql`, the notifier's
`portfolio.ts`, and the two rows in Settings. Where the build differs from the
plan below, §13 says how.

**The server side went live on 18 December**, at the owner's "Haan, dono
karo", in the order §13 gives: notify-enquiry first (version 13), then the
migration, after a rolled-back run of it against the live database. That run
found one thing, now fixed in the file: the project's default privileges grant
every new function to `anon` directly, so `link_portfolio_device` is revoked
from `anon` by name as well as from `PUBLIC`. Nobody receives anything until
the app release that carries the Settings rows: until then no phone can be
linked.

Read `MY_GOLD_PORTFOLIO_AUDIT.md` §8 first. The spec asked for four
notifications. Stage 7 built the one that needs no identity, the rate target.
The technical plan's §8 left out the two that do: a **weekly summary**, and an
alert when the customer's gold moves past what they paid for it. The audit
called those "a separate decision, not a stage". This document is that
decision, written out so it can be made.

---

## 0. The short answer

**Recommendation: do not build these yet.** On 18 December there is no
portfolio on the live database. Stages 5 to 8 reach phones only with release 19,
which has not been built. A notification about somebody's gold needs somebody
with gold in the app. Ship release 19, watch the usage tile on the admin
customers screen (Stage 7), and come back to this when people are using it.

When it is built, it is about the size of Stage 7: one migration, one change to
the notifier, two switches in Settings, and a release.

The decisions it needs from the owner are listed in §12. **The owner chose to
build now**; the rest went with the recommendations.

---

## 1. What exists today

Checked against the repository and, read-only, against the live database on
18 December.

- **`push_devices` is anonymous, by design.** A row is an FCM token, a
  platform, two timestamps and the phone's choices: rate alerts, new pieces,
  and since Stage 7 one rate target. Nothing in it says who holds the phone. The
  table is shut to `anon` and `authenticated`. A phone reaches it only through
  three definer functions: `register_push_device`, `forget_push_device` and
  `set_push_preferences`.
- **Every notification hangs off a database write.** The rate trigger on
  `gold_rates` posts the day's board to the `notify-enquiry` function. It also
  posts `previous`, which is where 24K and 22K stood just before this save, for
  the targets. The function picks the phones with a filter on `push_devices` and
  sends through FCM. It deletes the row of any token FCM reports as dead.
- **Repeats are stopped by small "sent" tables.** `rate_alerts_sent` holds one
  row per day, written by the trigger before it sends anything, so a correction
  later in the day is not news.
- **There is no scheduler.** `pg_cron` is available on the project but not
  installed. Nothing here runs on a clock.
- **The rate target remembers nothing per phone.** It fires when a save carries
  the rate _across_ the target: the figure before the save is on one side and
  the figure after it is on the other. Nothing is stored, and a target cannot go
  off every morning the rate stays past it.
- **Edge functions do not import `src/lib`.** Where a function needs the
  website's logic it carries a copy, with a comment saying it must stay
  identical and a test. `customer-accounts` does this, and so does the
  notifier's own `summaries.test.ts`.

---

## 2. Which alerts actually need to know whose gold it is

| Alert                    | Needs identity? | Why                                                 |
| ------------------------ | --------------- | --------------------------------------------------- |
| "My gold moved 2% today" | **No**          | See below: it is the rate.                          |
| Weekly summary           | **Yes**         | Grams held and gain over cost belong to one person. |
| "Past what I paid"       | **Yes**         | What was paid is one person's figure.               |

**"My gold moved X%" is a rate alert under another name.** Every purity the
shop quotes hangs off pathor. Pathor is the board's anchor, and the 24K and
22K rows are set from it (the rows are typed by hand, but they move together).
So the day's percentage move in anybody's gold is the day's move on the board,
give or take a fraction of a percent for the mix of purities. Building it per
person would cost the anonymity of `push_devices` and give the customer almost
nothing a rate alert does not. **If the owner wants it, the better build is
anonymous:** a "tell me when the rate moves more than X% in a day" choice next
to the rate target, with no link to anybody. That can ship on its own, without
the rest of this document.

That leaves two alerts that are personal by nature:

- **the weekly summary:** how this person's gold stands against what they paid
  for it;
- **the gain alert:** the board has just carried their gold past a mark they
  chose, against what they paid.

---

## 3. The link: how a phone comes to know whose gold it is

The audit's rule stands: **`push_devices` stays anonymous.** The link is a
separate table that the customer creates, knowingly, from their own session.

### 3.1 The table

`portfolio_push_links`

| Column          | Meaning                                                                              |
| --------------- | ------------------------------------------------------------------------------------ |
| `device_id`     | the `push_devices` row. **Unique**: one phone, one gold record. `ON DELETE CASCADE`. |
| `portfolio_id`  | the `gold_portfolios` row. `ON DELETE CASCADE`.                                      |
| `weekly`        | wants the weekly summary                                                             |
| `gain_mark_pct` | the mark for the gain alert, or null for none                                        |
| `lang`          | `en` or `ur`: the language the app was in when the choice was made                   |
| `created_at`    | when it was linked                                                                   |

RLS is on, with no policies, and everything is revoked from `anon` and
`authenticated`: the same arrangement as `push_devices`. Only the service role
and the two functions below touch it.

**A link with nothing to send is deleted, not kept.** With both choices off, the
row would only record who holds the phone. That is the one thing this design
exists not to keep.

### 3.2 The two functions

- **`link_portfolio_device(p_token, p_weekly, p_gain_mark_pct)`**: definer
  rights. It requires a signed-in session and finds the portfolio with the
  existing `current_portfolio_id()`. A phone the shop does not hold yet is
  registered wanting nothing of the board, since somebody can want news of their
  own gold and not the daily rate. It upserts on `device_id`, so a phone is
  linked to whoever switched it on last. With both choices off it deletes the
  link.
- **`unlink_portfolio_device(p_token)`**: definer rights, and it **needs no
  session**. Knowing the token means being that phone, and removing a link
  cannot harm anybody. It has to work without a session because sign-out is
  exactly when the session may already have expired. A phone row left wanting
  nothing at all goes with the link.

### 3.3 The life of a link

| Event                                                     | What happens to the link                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Customer switches either alert on                         | `link_portfolio_device` creates it                                                                  |
| Both alerts switched off                                  | the same call deletes it                                                                            |
| App starts, signed in, and the phone's own choice says on | linked again with today's token. The token can change, and a new token is a new `push_devices` row. |
| Sign-out                                                  | `unlink_portfolio_device` first, then sign-out                                                      |
| Account deleted (`portfolio-delete`)                      | the portfolio row goes; the cascade takes the link                                                  |
| Token dead or app uninstalled                             | the notifier deletes the `push_devices` row; the cascade takes the link                             |
| Somebody else signs in on the same phone                  | untied at the next launch; their Settings shows both off                                            |

A shared family phone has one link, held by whoever switched it on last.
Signing out removes it.

---

## 4. The weekly summary

### 4.1 When: with the first board of the week, not on a clock

The trigger already runs every time the board is saved. It can tell the first
save of a week the way it already tells the first save of a day: **one row per
week** in a `weekly_summaries_sent` table, keyed by the Monday of the week in
Pakistan time, and written by the trigger before it posts. That save then adds
`weekly: true` to what it sends the notifier, and the notifier sends the summary
to every linked phone that asked for it.

- No scheduler, no extension, and no second way into the notifier.
- If the shop puts up no board one week, no summary goes. Nothing changed that
  week, so there was nothing to summarise.
- The sent table holds dates only. Nothing personal is kept to stop a repeat.

**The alternative is `pg_cron`**: a fixed hour, say Sunday evening. Its cost is
an extension the owner installs, a job that calls the notifier through `pg_net`
with the same secret, and a summary that goes out even in a week when nothing
moved. Recommended: the board.

### 4.2 What it says

The default is percentages only (see §6). The wording is a draft for the owner:

|       | English                            | Urdu                           |
| ----- | ---------------------------------- | ------------------------------ |
| Title | Your gold this week                | آپ کا سونا، اس ہفتے            |
| Body  | +1.2% this week · +12.9% over cost | اس ہفتے +1.2% · لاگت سے +12.9% |

- "This week" is the customer's present holdings valued at this board against
  the same holdings at the first board on or after the same day last week. The
  trigger posts that older board with the week's first one. A purchase made
  during the week therefore does not count as a gain.
- "Over cost" is the dashboard's unrealised figure, in Stage 8's words: لاگت سے
  فرق, never وصول.
- **Not sent** when nothing is held, or when any held purity cannot be priced.
  The portfolio library already returns no total in that case rather than one
  that quietly leaves a holding out, and the notifier follows it.
- A tap opens the portfolio.

---

## 5. The gain alert: "past what I paid"

### 5.1 What it is

The customer picks a mark, and is told when a board carries their gold across
it, **in either direction**:

| Mark | Told when rising                                                      | Told when falling                                                               |
| ---- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 0%   | Your gold is back to what you paid · آپ کا سونا لاگت پر واپس آ گیا    | Your gold is now under what you paid · آپ کا سونا لاگت سے نیچے آ گیا            |
| +10% | Your gold is now 10% over cost · آپ کا سونا لاگت سے 10% اوپر پہنچ گیا | Your gold has fallen under 10% over cost · آپ کا سونا لاگت سے 10% کے نیچے آ گیا |

A short menu (0%, +5%, +10%, +20%) rather than a typed number: there are fewer
ways to get it wrong, and the switch fits on one row. The menu itself is the
owner's decision.

### 5.2 Crossed, not "is past": the Stage 7 rule

The notifier works out the customer's gain against cost at the board just
before this save, and again at this one. It tells the phone only when the mark
lies between the two. Nothing is stored per portfolio. The alert cannot fire
every morning the gold stays above the mark, and a gain that falls back and
crosses again is news again. This is the same reasoning as the rate target, and
it is tested the same way.

It needs `previous` for **every karat on the board**, not only 24K and 22K: a
21K holding is valued off pathor. That is a one-line change to the trigger's
query. The rate-target code reads only its own two karats, so it does not
change.

### 5.3 Only the board sets it off

A new purchase also changes the gain, because it changes the cost. But that is
the customer's own doing, and they are looking at the screen when they do it.
Saving an entry sends nothing.

### 5.4 A true thing the alert does not explain

Making charges are part of the cost. A bridal set with Rs. 15,000 of making on
Rs. 100,000 of gold starts about 13% under what was paid, and the 0% mark may
take months to reach. That is correct (audit §11, point 8). The owner has ruled out
explanatory paragraphs on screens, and the notification does not carry one
either.

---

## 6. What a notification may say, and who can read it

- **The lock screen.** By default Android shows a notification's text on the
  lock screen. A rupee figure there tells anybody who picks up the phone what
  its owner's gold is worth.
- **The route.** Every notification the app sends goes through Google's FCM
  servers to reach the phone. Today they carry the public board rate. These
  would carry a private figure.

**Recommendation: percentages only.** Rupee amounts stay inside the app, one
tap away. FCM also lets a notification be marked private for the lock screen.
That is worth setting, but it hides the text only if the phone's own setting
hides sensitive content, so it is a second layer, not the answer.

If the owner wants rupees in the notification, nothing else in this plan
changes. Only the wording in §4.2 and §5.1 does.

---

## 7. Where the arithmetic runs

The notifier has to value a portfolio, which the app does with
`src/lib/portfolio.ts` (holdings, weighted-average cost, `summarise`) and
`sellingRateFor` in `src/lib/rates.ts`.

- **A copy in the function, held identical by a test.** The function would
  carry its own `portfolio.ts` beside `index.ts`. A vitest suite runs the
  library's existing fixtures through **both** the library and the copy and
  requires the same answers. `summaries.test.ts` already imports the function
  this way. If the copy ever drifts, CI fails, not a customer's notification.
- **Not in SQL.** A second version in plpgsql would be harder to hold to the
  first than a TypeScript copy under the same tests.
- **What it reads.** With the service role it reads the links, then the
  transactions of the linked portfolios only. It reads a page at a time, as
  `listDeviceTokens` does today.

---

## 8. The app

- **Settings → Notifications** gets two rows, shown only while the phone is
  signed in to My Gold Portfolio: **Weekly summary** (a switch) and **Tell me
  when my gold passes** (off, or a mark from the menu). Every notification
  choice the app has is in Settings already. The dashboard gets nothing new.
- When either is first switched on, one line says that this phone will be tied
  to the gold record until sign-out. One line, by the owner's rule on notes.
- The choice is kept on the phone like the other notification choices. It is
  sent with `link_portfolio_device` at launch, and the phone calls
  `unlink_portfolio_device` before it signs out.
- Urdu in the counter's words, reviewed the way Stage 8 was.

---

## 9. Play Console

Tying a device's notification token to an account counts as "device or other
IDs" linked to a user, used for the app's own function. The Data safety form
must say so in the release that ships this. That change is the owner's, in
Console.

---

## 10. If approved: one stage, in this order

1. **Migration:** the link table, the two functions, `weekly_summaries_sent`,
   and the trigger change (`weekly`, plus `previous` for every karat). Checked
   with a rollback-only test, as Stage 7 was, before the owner applies it.
2. **Notifier:** the valuation copy and its parity test, then the weekly and
   gain sends. **Deploy it before the migration is applied**, for Stage 7's
   reason. The new function on the old database finds no links and no
   `weekly`, so it sends exactly what it sends today.
3. **App:** the two rows in Settings, link at launch, unlink at sign-out, and
   the strings. It reaches phones only with a release.
4. **Hand checks:** a test account with real entries, and board saves inside a
   rolled-back transaction. Confirm that one weekly summary goes, that a mark
   is crossed both ways, and that sign-out and account deletion leave no link
   behind.

---

## 11. What this plan does not do

- It does not touch `push_devices`. The rate alerts, the new-pieces alert and
  the rate target keep working exactly as they do, for every phone, signed in
  or not.
- It gives the admin no view of who is linked. A count could be added to the
  usage tile later, with no names, if it is wanted.
- It does not send on entry saves, only on board saves (§5.3).
- It does not build the per-person "moved X% today" alert. §2 says why, and
  what to build instead.

---

## 12. Decisions for the owner

**Answered 18 December: build now.** The other five were not answered, so the
build follows the recommendations: both alerts; percentages only; the marks 0%,
+5%, +10%, +20%, told both ways; the weekly summary with the week's first board;
no anonymous "moved X% today" alert. Any of them can still be changed before
the migration is applied.

1. **Now, or once people use the portfolio?** Recommended: once they do, after
   release 19.
2. **Which alerts:** the weekly summary, the gain alert, or both?
3. **Percentages only, or rupees too?** Recommended: percentages only (§6).
4. **The gain marks:** 0%, +5%, +10%, +20%? Told both ways?
5. **The weekly summary:** with the first board of the week, or at a fixed hour
   through `pg_cron`? Recommended: the board (§4.1).
6. **Separately:** an anonymous "the rate moved more than X% today" choice
   beside the rate target (§2). Wanted?

---

## 13. What was built, and where it differs from the plan

- **The language travels with the link.** The notifier does not know a phone's
  language, so the link stores the one the app was in, and Settings ties the
  phone again quietly when the app's language changes. Urdu notifications use
  the §4.2 and §5.1 wording.
- **One notification per save, per phone.** On the week's first board a phone
  owed both a crossed mark and its weekly summary gets the gain alert, with the
  weekly line as its body.
- **Who chose it is kept on the phone.** The phone stores the sign-in's user id
  with the choice. A different person signed in never sees it as on, and the old
  tie is undone at the next launch.
- **Deleting the gold record clears the phone's choice too**, so a fresh, empty
  record is not tied again at launch.
- **Private on the lock screen.** The notifier marks these two `PRIVATE`, and
  the app's "Your gold" channel is private as well.
- **The notifier's arithmetic is a copy held by a test.** `portfolio.test.ts`
  prices every purity on five kinds of board and summarises four hundred
  generated books through both the library and the copy, and requires the same
  answers.
- **Turning off every notification about the board keeps the phone** while it
  is tied, because the tie belongs to the phone's row.
- **Deploy order is the plan's:** the function first, then the migration.
