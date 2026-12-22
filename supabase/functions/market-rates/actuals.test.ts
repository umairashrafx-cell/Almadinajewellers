import { describe, expect, test } from "vitest";

import {
  actualSource,
  actualsWaitSeconds,
  blsEndpoint,
  beaActual,
  beaUrl,
  blsActual,
  blsRequest,
  blsRule,
  censusActual,
  censusUrl,
  empireActual,
  fedActual,
  parseBea,
  parseBls,
  parseCensus,
  parseEmpire,
  parseFred,
  parsePhilly,
  parseUmich,
  phillyActual,
  pendingReleases,
  claimsActual,
  referenceMonth,
  releaseKey,
  umichActual,
} from "./actuals.ts";

/** BLS's answer as it came back on 18 November 2026, trimmed to three months. */
function answer(series: Record<string, Array<[string, string, string]>>) {
  return {
    status: "REQUEST_SUCCEEDED",
    Results: {
      series: Object.entries(series).map(([seriesID, rows]) => ({
        seriesID,
        data: rows.map(([year, period, value]) => ({ year, period, value })),
      })),
    },
  };
}

const NOVEMBER = parseBls(
  answer({
    CES0000000001: [
      ["2026", "M10", "159293"],
      ["2026", "M09", "159128"],
      ["2026", "M08", "159068"],
    ],
    LNS14000000: [
      ["2026", "M10", "4.1"],
      ["2026", "M09", "4.2"],
    ],
    CUSR0000SA0: [
      ["2026", "M10", "337.476"],
      ["2026", "M09", "336.298"],
    ],
    CUSR0000SA0L1E: [
      ["2026", "M10", "339.900"],
      ["2026", "M09", "338.896"],
    ],
    CUUR0000SA0: [
      ["2026", "M10", "330.000"],
      ["2025", "M10", "321.000"],
      ["2025", "M13", "320.000"],
    ],
    WPSFD4: [
      ["2026", "M10", "160.254"],
      ["2026", "M09", "159.699"],
    ],
    WPSFD49104: [
      ["2026", "M10", "156.740"],
      ["2026", "M09", "156.230"],
    ],
  }),
)!;

function release(title: string, at = "2026-11-13T08:30:00-05:00") {
  return { title, currency: "USD", at };
}

describe("which releases BLS can answer", () => {
  test("matches the calendar's own titles exactly", () => {
    expect(blsRule(release("Non-Farm Employment Change"))?.series).toBe("CES0000000001");
    expect(blsRule(release("Core CPI m/m"))?.series).toBe("CUSR0000SA0L1E");
    expect(blsRule(release("CPI y/y"))?.series).toBe("CUUR0000SA0");
    expect(blsRule(release("Core PPI m/m"))?.series).toBe("WPSFD49104");
  });

  test("leaves alone what BLS does not publish, or another country's release", () => {
    // ADP's payrolls are ADP's, not the government's.
    expect(blsRule(release("ADP Non-Farm Employment Change"))).toBeNull();
    expect(blsRule(release("Retail Sales m/m"))).toBeNull();
    expect(blsRule(release("Unemployment Claims"))).toBeNull();
    expect(blsRule({ ...release("CPI m/m"), currency: "CAD" })).toBeNull();
  });
});

describe("referenceMonth", () => {
  test("is the month before the release, in New York's own date", () => {
    expect(referenceMonth("2026-11-13T08:30:00-05:00")).toEqual({ year: 2026, month: 10 });
    expect(referenceMonth("2027-01-09T08:30:00-05:00")).toEqual({ year: 2026, month: 12 });
    expect(referenceMonth("whenever")).toBeNull();
  });
});

describe("blsActual", () => {
  test("states payrolls as the change in thousands", () => {
    expect(blsActual(release("Non-Farm Employment Change"), NOVEMBER)).toBe("165K");
  });

  test("states the unemployment rate as published", () => {
    expect(blsActual(release("Unemployment Rate"), NOVEMBER)).toBe("4.1%");
  });

  test("works out CPI and PPI changes from the published indexes", () => {
    // 337.476 / 336.298 = +0.3503% — 0.4 at one decimal.
    expect(blsActual(release("CPI m/m"), NOVEMBER)).toBe("0.4%");
    expect(blsActual(release("Core CPI m/m"), NOVEMBER)).toBe("0.3%");
    expect(blsActual(release("PPI m/m"), NOVEMBER)).toBe("0.3%");
    expect(blsActual(release("Core PPI m/m"), NOVEMBER)).toBe("0.3%");
  });

  test("measures y/y against the same month a year before", () => {
    // 330 / 321 = +2.80%.
    expect(blsActual(release("CPI y/y"), NOVEMBER)).toBe("2.8%");
  });

  test("states a fall with its sign, and no change as 0.0%", () => {
    const data = parseBls(
      answer({
        CES0000000001: [
          ["2026", "M10", "159100"],
          ["2026", "M09", "159133"],
        ],
        CUSR0000SA0: [
          ["2026", "M10", "336.000"],
          ["2026", "M09", "336.000"],
        ],
        WPSFD4: [
          ["2026", "M10", "159.000"],
          ["2026", "M09", "159.500"],
        ],
      }),
    )!;
    expect(blsActual(release("Non-Farm Employment Change"), data)).toBe("-33K");
    expect(blsActual(release("CPI m/m"), data)).toBe("0.0%");
    expect(blsActual(release("PPI m/m"), data)).toBe("-0.3%");
  });

  test("gives nothing until BLS has the month the release is about", () => {
    // A December release asks about November, which this answer does not have —
    // and must not borrow October's figure instead.
    const december = "2026-12-11T08:30:00-05:00";
    expect(blsActual(release("CPI m/m", december), NOVEMBER)).toBeNull();
    expect(blsActual(release("Non-Farm Employment Change", december), NOVEMBER)).toBeNull();
  });
});

describe("parseBls", () => {
  test("refuses an answer that is not a success", () => {
    expect(parseBls(null)).toBeNull();
    expect(parseBls({ status: "REQUEST_NOT_PROCESSED", message: ["daily threshold"] })).toBeNull();
  });

  test("skips the annual average and anything unreadable", () => {
    const data = parseBls(
      answer({
        X: [
          ["2025", "M13", "1"],
          ["2025", "M01", "n/a"],
          ["2025", "M02", "2"],
        ],
      }),
    );
    expect([...(data?.X?.entries() ?? [])]).toEqual([["2025-02", 2]]);
  });
});

describe("pendingReleases", () => {
  const now = new Date("2026-11-13T14:00:00Z");
  const events = [
    release("CPI m/m"),
    release("CB Consumer Confidence"),
    release("PPI m/m", "2026-11-14T08:30:00-05:00"),
    release("Core CPI m/m", "2026-11-01T08:30:00-05:00"),
  ];

  test("asks only for released figures we read, from the last few days, still missing", () => {
    expect(pendingReleases(events, {}, now).map((e) => e.title)).toEqual(["CPI m/m"]);
    expect(pendingReleases(events, { [releaseKey(events[0]!)]: "0.4%" }, now)).toEqual([]);
  });

  test("asks for each series once, with last year for the y/y figures", () => {
    expect(blsRequest([release("CPI m/m"), release("CPI m/m")], now)).toEqual({
      seriesid: ["CUSR0000SA0"],
      startyear: "2025",
      endyear: "2026",
    });
  });
});

describe("retail sales from Census", () => {
  // Census's answer for October 2026, as it came back on 18 November.
  const october = parseCensus([
    ["cell_value", "category_code", "time_slot_id", "time", "data_type_code", "seasonally_adj"],
    ["0.2", "44X72", "0", "2026-10", "MPCSM", "yes"],
    ["0.6", "44Y72", "0", "2026-10", "MPCSM", "yes"],
    ["0.5", "44W72", "0", "2026-10", "MPCSM", "yes"],
  ])!;
  const tuesday = "2026-11-17T08:30:00-05:00";

  test("reads the headline and the ex-autos figure Census publishes", () => {
    expect(censusActual(release("Retail Sales m/m", tuesday), october)).toBe("0.2%");
    expect(censusActual(release("Core Retail Sales m/m", tuesday), october)).toBe("0.6%");
  });

  test("gives nothing for a month Census has not published", () => {
    expect(
      censusActual(release("Retail Sales m/m", "2026-12-15T08:30:00-05:00"), october),
    ).toBeNull();
  });

  test("refuses anything that is not its table", () => {
    expect(parseCensus(null)).toBeNull();
    expect(parseCensus({ error: "invalid key" })).toBeNull();
    expect(parseCensus([["something", "else"]])).toBeNull();
  });

  test("asks for one month, seasonally adjusted, as a per cent change", () => {
    const url = new URL(censusUrl(2026, 10, "KEY"));
    expect(url.searchParams.get("time")).toBe("2026-10");
    expect(url.searchParams.get("data_type_code")).toBe("MPCSM");
    expect(url.searchParams.get("seasonally_adj")).toBe("yes");
  });
});

describe("GDP and PCE from BEA", () => {
  function table(note: string, line: string, rows: Array<[string, string]>) {
    return parseBea({
      BEAAPI: {
        Results: {
          Notes: [{ NoteRef: "T10101", NoteText: note }],
          Data: rows.map(([TimePeriod, DataValue]) => ({
            LineNumber: line,
            TimePeriod,
            DataValue,
          })),
        },
      },
    });
  }

  const gdp = table(
    "Table 1.1.1. Percent Change From Preceding Period in Real Gross Domestic Product [Percent] - LastRevised: October 29, 2026",
    "1",
    [
      ["2026Q3", "3.4"],
      ["2026Q1", "2.5"],
      ["2026Q2", "2.2"],
    ],
  )!;

  test("reads the day the table was last revised", () => {
    expect(gdp.revised).toBe("2026-10-29");
  });

  test("takes the latest quarter on the day the table was revised", () => {
    expect(beaActual(release("Advance GDP q/q", "2026-10-29T08:30:00-04:00"), gdp)).toBe("3.4%");
  });

  test("gives nothing until the table has been revised for this release", () => {
    // The second estimate lands on 25 November; until BEA revises the table
    // that day, its latest figure is the advance estimate and must not be
    // shown as the second one.
    expect(beaActual(release("Prelim GDP q/q", "2026-11-25T08:30:00-05:00"), gdp)).toBeNull();
  });

  test("reads core PCE from its own line", () => {
    const pce = parseBea({
      BEAAPI: {
        Results: {
          Notes: [{ NoteText: "Table 2.8.7. ... - LastRevised: November 25, 2026" }],
          Data: [
            { LineNumber: "1", TimePeriod: "2026M10", DataValue: "0.2" },
            { LineNumber: "25", TimePeriod: "2026M09", DataValue: "0.3" },
            { LineNumber: "25", TimePeriod: "2026M10", DataValue: "-0.0" },
          ],
        },
      },
    })!;
    const day = "2026-11-25T08:30:00-05:00";
    expect(beaActual(release("Core PCE Price Index m/m", day), pce)).toBe("0.0%");
    expect(beaActual(release("PCE Price Index m/m", day), pce)).toBe("0.2%");
  });

  test("refuses a table with no revision date", () => {
    expect(parseBea({ BEAAPI: { Results: { Data: [] } } })).toBeNull();
    expect(parseBea({ BEAAPI: { Results: { Error: { APIErrorCode: "3" } } } })).toBeNull();
  });

  test("asks for this year and last", () => {
    const url = new URL(beaUrl("T10101", "Q", new Date("2026-11-18T00:00:00Z"), "KEY"));
    expect(url.searchParams.get("Year")).toBe("2025,2026");
    expect(url.searchParams.get("TableName")).toBe("T10101");
  });
});

describe("actualSource", () => {
  test("names the agency for each release we read", () => {
    expect(actualSource(release("CPI m/m"))).toBe("bls");
    expect(actualSource(release("Retail Sales m/m"))).toBe("census");
    expect(actualSource(release("Final GDP q/q"))).toBe("bea");
    expect(actualSource(release("Unemployment Claims"))).toBe("claims");
    expect(actualSource(release("Prelim UoM Consumer Sentiment"))).toBe("umich");
  });

  /*
   * The surveys nobody publishes free. A dash on one of these is the page
   * working: there is no official feed to read the figure from, and making
   * one up is the one thing this file must never do.
   */
  test("names none for a licensed survey", () => {
    expect(actualSource(release("CB Consumer Confidence"))).toBeNull();
    expect(actualSource(release("ISM Manufacturing PMI"))).toBeNull();
    expect(actualSource(release("Flash Manufacturing PMI"))).toBeNull();
  });
});

describe("how often the agencies are asked", () => {
  const cpi = release("CPI m/m", "2026-12-10T08:30:00-05:00");
  const at = (minutes: number) => new Date(Date.parse(cpi.at) + minutes * 60_000);

  test("every minute for the first twenty minutes after a release", () => {
    expect(actualsWaitSeconds([cpi], at(0))).toBe(60);
    expect(actualsWaitSeconds([cpi], at(3))).toBe(60);
    expect(actualsWaitSeconds([cpi], at(20))).toBe(60);
  });

  test("every quarter of an hour after that", () => {
    expect(actualsWaitSeconds([cpi], at(21))).toBe(900);
    expect(actualsWaitSeconds([cpi], at(600))).toBe(900);
  });

  test("uses BLS's registered API only when a key is set", () => {
    expect(blsEndpoint(undefined)).toContain("/v1/");
    expect(blsEndpoint("KEY")).toContain("/v2/");
  });
});

describe("the Philly Fed index from the Philadelphia Fed", () => {
  // The head and tail of bos_dif.csv as the bank published it on 19 November 2026.
  const csv = [
    "DATE,GAC,NOC,SHC,UOC",
    "May-68,32.2,30.6,32.5,6.0",
    "Sep-26,37.8,29.2,27.7,20.4",
    "Oct-26,20.9,4.3,15.3,2.4",
    "Nov-26,6.3,-0.4,25.7,-4.4",
  ].join("\r\n");
  const data = parsePhilly(csv)!;
  const thursday = "2026-11-19T08:30:00-05:00";

  test("reads the headline for the month the survey is released in", () => {
    expect(phillyActual(release("Philly Fed Manufacturing Index", thursday), data)).toBe("6.3");
  });

  test("matches the calendar's own previous reading for the month before", () => {
    expect(
      phillyActual(release("Philly Fed Manufacturing Index", "2026-10-15T08:30:00-04:00"), data),
    ).toBe("20.9");
  });

  test("gives nothing until the bank has published the month", () => {
    expect(
      phillyActual(release("Philly Fed Manufacturing Index", "2026-12-17T08:30:00-05:00"), data),
    ).toBeNull();
  });

  test("reads two-digit years across the centuries", () => {
    expect(data.get("1968-05")?.GAC).toBe("32.2");
    expect(data.get("2026-11")?.GAC).toBe("6.3");
  });

  test("refuses anything that is not the bank's file", () => {
    expect(parsePhilly(null)).toBeNull();
    expect(parsePhilly("<html>Not found</html>")).toBeNull();
    expect(parsePhilly("DATE,XYZ\nNov-26,1")).toBeNull();
  });

  test("is the source for the Philly Fed index and nothing else", () => {
    expect(actualSource(release("Philly Fed Manufacturing Index"))).toBe("philly");
    expect(actualSource(release("Empire State Manufacturing Index"))).toBe("empire");
  });
});

describe("the Empire State index from the New York Fed", () => {
  // The head and tail of ESMS_SeasonallyAdjusted_Diffusion.csv as the bank
  // published it on 23 November 2026, trimmed to its first columns.
  const csv = [
    "surveyDate,GACDISA,NOCDISA,SHCDISA,ASCDISA",
    "2001-07-31,-13.3,7.0,-9.1,ND",
    "2026-09-30,7.6,2.0,-3.2,-11.9",
    "2026-10-31,25.5,23.2,13.1,-15.1",
    "2026-11-30,7.8,3.0,8.8,-9.2",
  ].join("\r\n");
  const data = parseEmpire(csv)!;
  const empire = (at: string) => release("Empire State Manufacturing Index", at);

  test("reads the headline for the month the survey is released in", () => {
    expect(empireActual(empire("2026-11-16T08:30:00-05:00"), data)).toBe("7.8");
    expect(empireActual(empire("2026-10-15T08:30:00-04:00"), data)).toBe("25.5");
  });

  test("gives nothing until the bank has published the month", () => {
    expect(empireActual(empire("2026-12-15T08:30:00-05:00"), data)).toBeNull();
  });

  test("reads the month from the bank's month-end dates", () => {
    expect(data.get("2001-07")?.GACDISA).toBe("-13.3");
    expect(data.get("2026-11")?.NOCDISA).toBe("3.0");
  });

  test("refuses anything that is not the bank's file", () => {
    expect(parseEmpire(null)).toBeNull();
    expect(parseEmpire("<html>Not found</html>")).toBeNull();
    expect(parseEmpire("surveyDate,XYZ\n2026-11-30,1")).toBeNull();
  });

  test("is the source for the Empire State index and nothing else", () => {
    expect(actualSource(empire("2026-11-16T08:30:00-05:00"))).toBe("empire");
    expect(actualSource(release("Philly Fed Manufacturing Index"))).toBe("philly");
    expect(actualSource(release("Richmond Manufacturing Index"))).toBeNull();
  });
});

/*
 * The St. Louis Fed's DFEDTARU as it stood on 11 December 2026: the upper
 * bound of the target range, one row a day, the new range taking effect the
 * day after the meeting ends.
 */
const FRED_CSV = [
  "observation_date,DFEDTARU",
  "2026-12-07,4.00",
  "2026-12-08,4.00",
  "2026-12-09,4.00",
  "2026-12-10,4.25",
].join("\n");

const DECISION = {
  title: "Federal Funds Rate",
  currency: "USD",
  at: "2026-12-09T14:00:00-05:00",
};

describe("the Fed's own decision", () => {
  test("is a release we fill, which it was not before", () => {
    expect(actualSource(DECISION)).toBe("fed");
  });

  test("is only the Fed's, and only in dollars", () => {
    expect(actualSource({ ...DECISION, title: "Fed Chair Powell Speaks" })).toBe(null);
    expect(actualSource({ ...DECISION, currency: "EUR" })).toBe(null);
  });

  test("reads the CSV the Fed publishes", () => {
    const data = parseFred(FRED_CSV);
    expect(data?.get("2026-12-10")).toBe(4.25);
    expect(parseFred("<!doctype html>")).toBe(null);
    expect(parseFred(null)).toBe(null);
  });

  test("leaves out a day the Fed has not published", () => {
    const data = parseFred("observation_date,DFEDTARU\n2026-12-10,.");
    expect(data).toBe(null);
  });

  /*
   * The range takes effect the day after the meeting, so the figure is the
   * first one published past the decision's own date -- not the 4.00 sitting
   * on the date itself, which is the rate the decision replaced.
   */
  test("is the rate the decision set, not the one it replaced", () => {
    expect(fedActual(DECISION, parseFred(FRED_CSV)!)).toBe("4.25%");
  });

  test("reads a hold as the same number again", () => {
    const held = parseFred("observation_date,DFEDTARU\n2026-12-09,4.00\n2026-12-10,4.00")!;
    expect(fedActual(DECISION, held)).toBe("4.00%");
  });

  /*
   * The afternoon of the announcement: the Fed has said what it is doing but
   * has published nothing past that day. A dash is right until it does.
   */
  test("shows nothing until the Fed has published the day after", () => {
    const sameDay = parseFred("observation_date,DFEDTARU\n2026-12-08,4.00\n2026-12-09,4.00")!;
    expect(fedActual(DECISION, sameDay)).toBe(null);
  });

  test("is still chased the day after, inside the look-back", () => {
    const aDayLater = new Date("2026-12-10T20:00:00Z");
    expect(pendingReleases([DECISION], {}, aDayLater)).toEqual([DECISION]);
  });
});

/** The St. Louis Fed's ICSA, as it stood on 22 December 2026. */
const CLAIMS_CSV = [
  "observation_date,ICSA",
  "2026-11-28,222000",
  "2026-12-05,195000",
  "2026-12-12,181000",
].join("\n");

const CLAIMS = { title: "Unemployment Claims", currency: "USD", at: "2026-12-17T08:30:00-05:00" };

describe("jobless claims from the St. Louis Fed", () => {
  test("is a release we fill, which it was not before", () => {
    expect(actualSource(CLAIMS)).toBe("claims");
    expect(actualSource({ ...CLAIMS, currency: "EUR" })).toBeNull();
  });

  test("prints the week in thousands, the way the calendar does", () => {
    expect(claimsActual(CLAIMS, parseFred(CLAIMS_CSV)!)).toBe("181K");
  });

  /*
   * Thursday reports the week that ended on the Saturday before it. The
   * newest row on the morning of the 24th is still the 12th, and printing it
   * would put the week before last under this week's release.
   */
  test("waits for its own week rather than taking the newest", () => {
    const next = { ...CLAIMS, at: "2026-12-24T08:30:00-05:00" };
    expect(claimsActual(next, parseFred(CLAIMS_CSV)!)).toBeNull();
  });

  test("reads a holiday Wednesday as the same week as the Thursday", () => {
    const moved = { ...CLAIMS, at: "2026-12-16T08:30:00-05:00" };
    expect(claimsActual(moved, parseFred(CLAIMS_CSV)!)).toBe("181K");
  });
});

/** Michigan's table, as it stood on 22 December 2026. */
const UMICH = [
  "Month,YYYY,ICS_ALL",
  "October,2026,48",
  "November,2026,51.5",
  "December,2026,56.4",
].join("\n");

const SENTIMENT = {
  title: "Prelim UoM Consumer Sentiment",
  currency: "USD",
  at: "2026-12-11T10:00:00-05:00",
};

describe("consumer sentiment from Michigan", () => {
  test("reads the table the university publishes", () => {
    expect(parseUmich(UMICH)?.get("2026-12")).toBe(56.4);
    expect(parseUmich("<!doctype html>")).toBeNull();
    expect(parseUmich(null)).toBeNull();
  });

  test("reports on the month it is released in, to one decimal", () => {
    expect(umichActual(SENTIMENT, parseUmich(UMICH)!)).toBe("56.4");
    expect(umichActual({ ...SENTIMENT, at: "2026-10-09T10:00:00-04:00" }, parseUmich(UMICH)!)).toBe(
      "48.0",
    );
  });

  test("shows nothing until the month is in the table", () => {
    const january = { ...SENTIMENT, at: "2027-01-15T10:00:00-05:00" };
    expect(umichActual(january, parseUmich(UMICH)!)).toBeNull();
  });

  /*
   * The table holds one value a month, and at the moment of the revision it
   * is still the preliminary figure. That number under a card saying revised
   * would be the wrong one, so the revision is not ours to fill.
   */
  test("leaves the revision alone", () => {
    expect(actualSource({ ...SENTIMENT, title: "Revised UoM Consumer Sentiment" })).toBeNull();
  });
});
