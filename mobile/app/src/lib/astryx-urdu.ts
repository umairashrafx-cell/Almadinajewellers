/**
 * Urdu for the words Astryx's own controls say, on the entry form.
 *
 * Astryx ships no Urdu catalog, so without these the form's own labels are
 * Urdu and the controls' are English: "Open calendar", "Clear Weight". Only
 * what the form's controls can say is here -- the date input and its picker,
 * the number boxes, the purity list, the clear buttons. Everything else falls
 * back to English, as Astryx does for any key a locale lacks.
 *
 * Keys and placeholders are Astryx's (core/locales/en.json); the placeholders
 * in braces are filled in by Astryx and must be kept as they are.
 */
export const ASTRYX_URDU: Record<string, string> = {
  "@astryx.dateInput.placeholder": "تاریخ چنیں",
  "@astryx.dateInput.dialogLabel": "تاریخ چنیں",
  "@astryx.dateInput.openCalendar": "کیلنڈر کھولیں",
  "@astryx.dateInput.closeCalendar": "کیلنڈر بند کریں",
  "@astryx.dateInput.toggleCalendarClose": "کیلنڈر بند کریں",
  "@astryx.dateInput.clear": "{label} صاف کریں",
  "@astryx.dateInput.invalidDate": "درست تاریخ لکھیں",
  "@astryx.dateInput.resetPicking": "دوبارہ",
  "@astryx.dateInput.savePicking": "محفوظ کریں",
  "@astryx.dateInput.doneChoosingMonth": "ٹھیک ہے",
  "@astryx.dateInput.monthWheel": "مہینہ",
  "@astryx.dateInput.yearWheel": "سال",
  "@astryx.calendar.previousMonth": "پچھلا مہینہ",
  "@astryx.calendar.nextMonth": "اگلا مہینہ",
  "@astryx.numberInput.clearLabel": "{label} صاف کریں",
  "@astryx.numberInput.invalidNumber": "درست عدد لکھیں",
  "@astryx.selector.placeholder": "چنیں…",
  "@astryx.selector.clearLabel": "{label} صاف کریں",
  "@astryx.textInput.clearLabel": "{label} صاف کریں",
  "@astryx.inputClearButton.tooltip": "صاف کریں",
  "@astryx.field.optional": "اختیاری",
  "@astryx.field.required": "ضروری",
  "@astryx.field.errorFallback": "غلط اندراج",
  "@astryx.keyboardHint.toNavigate": "آگے پیچھے جانے کے لیے",
};
