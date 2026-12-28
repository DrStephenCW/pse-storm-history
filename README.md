# Storms Aren't Flukes: 5.8 Years of PSE Power Outages

A standalone static summary of major Puget Sound Energy (PSE) and Sammamish power outages and restoration times from **March 5, 2021 through December 28, 2026**.

Live site: [https://drstephencw.github.io/pse-storm-history/](https://drstephencw.github.io/pse-storm-history/)

GitHub Pages can serve this repository directly from the `main` branch root. There is no build step. Open `index.html` through any static file server so `./data/storms.json` can load.

## Data Sources & Credits

Please credit both sources if you reuse these figures:

1. **Historical snapshot archive:** Billy Richardson's [`richardsondev/pse-outages`](https://github.com/richardsondev/pse-outages) repository on GitHub — 130,304 valid snapshots from March 5, 2021 through December 28, 2026, at about a 20-minute cadence.
2. **Underlying utility data:** [Puget Sound Energy (PSE) Outage Map](https://www.pse.com/en/outage/outage-map) public outage feed.

The verified event list lives in [`data/storms.json`](./data/storms.json).

## Data definitions

- **Coverage:** March 5, 2021 – December 28, 2026 (130,304 valid snapshots at ~20-minute cadence).
- **Storm definition:** continuous stretch above threshold; dips below threshold shorter than 12 hours stay part of the same storm (keeps Dec 20 snowstorm and Dec 26 windstorm distinct).
- **Major PSE storm:** peak ≥ 25,000 PSE customers out (32 events). Restoration time = first snapshot > 5,000 to first snapshot ≤ 5,000.
- **Sammamish-specific outage:** peak ≥ 1,000 Sammamish customers out while PSE peak < 25,000 (30 events). Restoration time = first snapshot > 200 to first snapshot ≤ 200. Exact map title match `"Sammamish"` (excludes `"West Lake Sammamish"` and `"Sammamish Valley"`).
- **Multi-day storm:** kept > 5,000 PSE customers out for 2+ days (11 events), measured with PSE restoration time of 48 hours or more.
- **Schema note:** before June 24, 2025 PSE reported a single summary count; since then it is unplanned + planned + PSPS.
- **Gaps:** 47 archive gaps > 3 hours and 60 empty snapshots; none fell within a day of a listed event. Restoration durations are accurate to roughly one ~20-minute snapshot interval.

## Headline figures

- 32 major storms (≥ 25,000 PSE customers out; 3 to 7 every Jul–Jun season)
- 11 multi-day storms (5 of 6 seasons)
- Worst PSE peak: 432,805 customers (Nov 2024 bomb cyclone; 6.2 days to restore)
- Record Sammamish peak: 26,011 customers (Dec 26, 2026 windstorm)
- Longest restoration: 147.8 hours (Nov 19–25, 2024); the Dec 2026 snowstorm was #2 at 118.3 h

## Local preview

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.
