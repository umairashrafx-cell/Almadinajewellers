import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./index.css";
import { applyTheme, followPhoneTheme } from "./lib/settings";
import { applyLang, getLang } from "@/lib/i18n";

/*
 * The theme, before anything is drawn by React.
 *
 * The script at the top of index.html has usually done this already, from one
 * word in storage. This is the same answer worked out properly — and the one
 * that counts if that word was ever missing or wrong.
 */
applyTheme();
followPhoneTheme();

/*
 * The language, likewise before the first paint: an Urdu reader should never
 * see the screens laid out left-to-right for a frame. lang and dir on <html>
 * are what every logical utility and the :lang(ur) rules follow.
 */
applyLang(getLang());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
