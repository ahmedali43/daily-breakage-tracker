# Daily Breakage Tracker

Installable **Progressive Web App (PWA)** for logging and analyzing daily glassware, chinaware, cutlery, and equipment breakage across 8 hospitality outlets — now with **Supabase Team Sync** so every staff phone sees the exact same shared records.

## Install on Your Phone
Open the GitHub Pages link on your phone:
- **iPhone (Safari)**: Tap **Share** → **Add to Home Screen** → **Add**
- **Android (Chrome)**: Tap **Install** in the app header (or **⋮** → **Install app**)

Works offline after the first visit — all styles, icons, and scripts are bundled locally.

## Share the Same Records Across All Staff Phones (Team Sync)
1. Create a free project at **supabase.com**.
2. Open **SQL Editor → New query**, paste [supabase/schema.sql](supabase/schema.sql), and click **Run** (also copyable right inside the app under **Local → Supabase Setup SQL**).
3. In **Project Settings → API Keys**, copy your **Project URL** and **Publishable key** (or legacy `anon` key — never use a secret/service key).
4. In the app, tap **Local** in the top bar → enter the URL, key, and a shared **Team Code** (min 4 characters) → tap **Test & Connect**.
5. Tap **Share team link** and send it to your staff (e.g., WhatsApp). When each staff member opens that link once, their phone automatically joins the exact same live breakage log.

Offline edits are queued on the device and synced automatically once Wi-Fi returns. Deletes use soft-delete tombstones so deletions propagate across every device.

## Features
- **8 Outlets**: Nara, Tamra Café, Sky5 Café, Banquet, Blu Club House, Room Service, Events, Shisha Outlet
- **4 Classifications**: Chinaware, Glassware, Cutlery, Other (full item catalog + search + custom items)
- **4-Step Add / Edit Flow**: Outlet → Classification → Item → Quantity, date, optional unit cost, reporter, and reason
- **History**: Date presets, search, outlet/classification/date filters, inline edit/delete with Undo, and CSV export
- **Summary**: Last 7 days trend chart, breakdowns by classification and outlet, Chinaware & Glassware item breakdowns, and Most broken items
- **Outlets Overview**: Per-outlet Today / Week / Month totals

## Optional Shared Team Server (Bun + SQLite)
An optional self-hosted backend is included in `server/`:
```bash
bun start   # http://localhost:3000 (creates data/breakage.db)
bun test    # run API tests
```
