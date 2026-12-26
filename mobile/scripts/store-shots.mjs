/**
 * The Play listing's pictures, taken from the running app.
 *
 *   bun run dev                      (in mobile/, leave it running)
 *   bun run store:shots              raw captures, then the framed set
 *   bun run store:shots -- frames    re-frame the existing raw captures only
 *   bun run store:check              then check every size against Play
 *
 * Step one opens the app's own screens in a headless Chrome at 360 x 640 CSS
 * pixels and a pixel ratio of 3 — a 1080 x 1920 phone — and saves each as it
 * is: play-store/raw/<id>.png. Nothing is drawn in; the figures are whatever
 * the shop had published when the picture was taken.
 *
 * Step two puts each raw capture in templates/frame.html with its caption from
 * captions.json (play-store/screenshots-2026/), and builds the 1024 x 500
 * feature graphic (feature-graphic-2026-1024x500.png) from
 * templates/feature.html around the rate board.
 *
 * APP_URL overrides where the app is served; the default is the dev server's
 * own port from mobile/package.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import sharp from "sharp";

import { launch, sleep } from "./cdp.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const store = resolve(here, "..", "play-store");
const rawDir = join(store, "raw");
const framedDir = join(store, "screenshots-2026");
const templates = join(store, "templates");

const APP_URL = process.env.APP_URL ?? "http://localhost:5173";
const { shots } = JSON.parse(readFileSync(join(store, "captions.json"), "utf8"));

/** Moves the app to a screen the way its own back button does: through history. */
const SHOW = `window.__show = (view) => {
  history.pushState({ view }, "");
  dispatchEvent(new PopStateEvent("popstate", { state: { view } }));
};`;

/**
 * What each screen needs before it is worth a picture. Keyed by the ids in
 * captions.json; "home" is captured too, for the feature graphic.
 */
const SETUP = {
  home: { wait: 3500, run: "" },
  rate: { wait: 3500, run: `__show("rate")` },
  // The door, signed out. The dashboard needs an account, so its picture is taken by hand.
  portfolio: { wait: 3000, run: `__show("portfolio")` },
  pieces: { wait: 6000, run: `__show("pieces")` },
  // The first piece in the case, opened the way a customer opens it.
  piece: {
    wait: 4000,
    run: `__show("pieces");
      await new Promise((r) => setTimeout(r, 6000));
      document.querySelector("main button.card-lift")?.click();`,
  },
  /*
   * Invented figures, typed in the way a customer would: 5 tola of 22K and
   * Rs 2,00,000 in cash. Scrolled so the answer and its share buttons sit
   * just above the tab bar.
   */
  zakat: {
    wait: 2000,
    run: `__show("zakat");
      await new Promise((r) => setTimeout(r, 3000));
      const type = (input, value) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const boxes = [...document.querySelectorAll('main input[type="text"]')];
      type(boxes[0], "5");
      type(boxes[2], "200000");
      await new Promise((r) => setTimeout(r, 500));
      const answer = document.querySelector('[aria-label="Your zakat"]');
      if (answer) window.scrollTo({ top: answer.getBoundingClientRect().bottom + scrollY - 566, behavior: "instant" });`,
  },
  account: { wait: 3000, run: `__show("account")` },
  international: {
    wait: 1500,
    // Down past the TradingView chart to the shop's own reference board.
    run: `__show("rate");
      await new Promise((r) => setTimeout(r, 2500));
      document.getElementById("rates-tab-international")?.click();
      await new Promise((r) => setTimeout(r, 6000));
      const board = [...document.querySelectorAll("main *")].find((el) => el.children.length === 0 && /^reference board$/i.test(el.textContent.trim()));
      if (board) window.scrollTo({ top: board.getBoundingClientRect().top + scrollY - 84, behavior: "instant" });`,
  },
  settings: { wait: 3000, run: `__show("settings")` },
};

/** Play wants screenshots and the feature graphic without an alpha channel. */
async function opaque(png) {
  return sharp(png).flatten({ background: "#F9F6F2" }).png({ compressionLevel: 9 }).toBuffer();
}

async function captureRaw(page) {
  mkdirSync(rawDir, { recursive: true });
  // SHOT=calculator,saved retakes just those.
  const only = process.env.SHOT?.split(",");
  const ids = ["home", ...shots.map((s) => s.id)].filter((id) => !only || only.includes(id));

  for (const id of ids) {
    const setup = SETUP[id];
    if (!setup) throw new Error(`No setup for "${id}" in store-shots.mjs`);

    await page.viewport(360, 640, 3, true);
    await page.goto(`${APP_URL}/`, 500);
    // A clean phone for every picture, so one screen's state never leaks into the next.
    await page.run(`localStorage.clear(); true`);
    await page.goto(`${APP_URL}/`, 1500);
    await page.run(`(async () => { ${SHOW} ${setup.run}; return true; })()`);
    await sleep(setup.wait);

    const file = join(rawDir, `${id}.png`);
    writeFileSync(file, await opaque(await page.png()));
    console.log(`raw     ${id}`);
  }
}

async function frame(page) {
  mkdirSync(framedDir, { recursive: true });
  const template = pathToFileURL(join(templates, "frame.html")).href;

  for (const [index, shot] of shots.entries()) {
    const params = new URLSearchParams({
      shot: `../raw/${shot.id}.png`,
      title: shot.title,
      urdu: shot.urdu,
      sub: shot.sub,
    });
    await page.viewport(1080, 1920, 1, false);
    await page.goto(`${template}?${params}`, 300);
    await page.run(`document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))`);

    const name = `phone-${index + 1}-${shot.id}.png`;
    writeFileSync(join(framedDir, name), await opaque(await page.png()));
    console.log(`framed  ${name}`);
  }

  await page.viewport(1024, 500, 1, false);
  await page.goto(pathToFileURL(join(templates, "feature.html")).href, 300);
  await page.run(`document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))`);
  // Beside the older brand-only graphic rather than over it: which one goes up is the owner's call.
  writeFileSync(join(store, "feature-graphic-2026-1024x500.png"), await opaque(await page.png()));
  console.log("framed  feature-graphic-2026-1024x500.png");
}

const only = process.argv[2];
const page = await launch();
try {
  if (only !== "frames") await captureRaw(page);
  if (only !== "raw") await frame(page);
} finally {
  await page.close();
}
