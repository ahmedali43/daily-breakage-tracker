# Daily Breakage Tracker

Installable **Progressive Web App (PWA)** for logging and analyzing daily glassware, chinaware, cutlery, and equipment breakage across 8 hospitality outlets.

## Install on Your Phone
Open the GitHub Pages link on your phone:
- **iPhone (Safari)**: Tap **Share** → **Add to Home Screen** → **Add**
- **Android (Chrome)**: Tap **Install** in the app header (or **⋮** → **Install app**)

Works offline after the first visit — all styles, icons, and scripts are bundled locally and entries persist in your device's `localStorage`.

## Features
- **8 Outlets**: Nara, Tamra Café, Sky5 Café, Banquet, Blu Club House, Room Service, Events, Shisha Outlet
- **4 Classifications**: Chinaware, Glassware, Cutlery, Other (full item catalog + search + custom items)
- **4-Step Add / Edit Flow**: Outlet → Classification → Item → Quantity, date, optional unit cost, reporter, and reason
- **History**: Date presets, search, outlet/classification/date filters, inline edit/delete with Undo, and CSV export
- **Summary**: Last 7 days trend chart, breakdowns by classification and outlet, Chinaware & Glassware item breakdowns, and Most broken items
- **Outlets Overview**: Per-outlet Today / Week / Month totals

## Optional Shared Team Server (Bun + SQLite)
An optional backend is included in `server/` if you want multiple staff phones to share one database:
```bash
bun start   # http://localhost:3000 (creates data/breakage.db)
bun test    # run API tests
```
