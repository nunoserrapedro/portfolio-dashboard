# Portfolio Dashboard

A clean, privacy-first personal wealth dashboard synced directly with Google Sheets from your browser (zero backend server, zero stored financial data).

## Features
- **Live two-way Google Sheets sync:** Reads live market-priced totals from your spreadsheet and writes balance edits directly back to raw input cells after confirmation (formulas stay untouched).
- **What-If Simulator:** Test BTC price changes, stock moves, and education-fund toggles with real-time breakeven calculations.
- **Quick-Edit & Broker CSV Import:** Update stock share counts, broker cash, Bitcoin wallets, mortgages, and pensions—or upload an IBKR / Trading 212 positions CSV.
- **Privacy Mode & Dark Mode:** One-click currency blur and light/dark theme toggle.

## Setup
1. Enable the **Google Sheets API** in a Google Cloud project (free, no billing account required).
2. Create an **OAuth 2.0 Web Client ID** and add your site origin (e.g. `https://<username>.github.io`) under **Authorized JavaScript origins**.
3. Open the deployed site, paste your OAuth Client ID and Google Sheet URL/ID, and click **Sign in with Google**.
