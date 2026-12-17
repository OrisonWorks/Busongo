# Busongo.

Research, screening, backtesting and fixed-income analytics for the Zambian market — LuSE equities, BoZ government securities (GRZ bonds, T-bills, yield curve), and macro rates

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind v4 · Prisma 7 + PostgreSQL (via `@prisma/adapter-pg`) · Playwright (LuSE scraper) · Recharts / Lightweight Charts · Vitest

Requires Node.js 24 or later. `DATABASE_URL` is read from the environment or `.env` by the app, the `npm run` scripts and the Prisma CLI (`prisma.config.ts`). Migrations use a direct connection: `DIRECT_URL` or `DATABASE_URL_UNPOOLED` if set, otherwise a Neon `-pooler` URL is switched to its direct host (see `prisma.config.ts`).

## Getting started
```bash
cp .env.example .env            # fill in DATABASE_URL and AUTH_SECRET at minimum
docker run -d --name busongo-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=app -p 5432:5432 postgres:16
npm install
npx playwright install chromium # needed for LuSE ingestion
npm run db:migrate
npm run db:seed                 # securities, sectors, blog posts
npm run ingest -- boz crypto luse
npm run dev
```
Register with an address listed in `ADMIN_EMAILS`, then open the confirmation link emailed to it to get access to `/admin` (without `RESEND_API_KEY` the email, link included, is printed in the server log). Resetting the password through the emailed link also confirms the address.

`AUTH_SECRET` is required in production: the app refuses to sign or read sessions without it (`openssl rand -hex 32`).

## Data sources
| Source | What | How |
|---|---|---|
| luse.co.zm | Daily equity prices, LASI, market summary, listed bonds, SENS | Headless Chromium (plain HTTP is blocked). LuSE's site also blocks GitHub's servers, so daily prices and SENS announcements are pasted into /admin; `.github/workflows/luse-reminder.yml` opens a GitHub issue when prices are missing or incomplete |
| boz.zm JSON APIs | T-bill & bond auctions, MPR, inflation, interbank, OLF, USD/ZMW | `fetch` |
| data-api.binance.vision | Daily crypto candles | `fetch` |

LuSE publishes only the current session, so equity history accumulates from the first run. Load older history (and fundamentals) via CSV at `/admin`:
- Prices: `date,symbol,close,open,high,low,volume,value,trades`
- Fundamentals: `symbol,fiscalyear,revenue,grossprofit,operatingprofit,netincome,totalassets,totalliabilities,totalequity,totaldebt,cash,operatingcashflow,capex,eps,dps,sharesoutstanding,sourceurl`

## Scheduling
- `.github/workflows/ingest.yml` — weekdays after market close; runs every ingestor except LuSE (needs the `DATABASE_URL` repo secret).
- `vercel.json` cron → `/api/cron` — BoZ + crypto only (no headless browser on Vercel).

## Scripts
`npm run dev | build | start | lint | typecheck | test | db:migrate | db:seed | ingest`

## Configuration
Brand, fees and plans live in `src/config/` (`brand.ts`, `fees.ts`, `plans.ts`). LuSE fees are modelled at 1.375% per side (SEC 0.125%, LuSE 0.25%, broker 1%).

## Payments
`src/lib/pay` has a sandbox provider (default) and a generic HTTP Mobile Money aggregator (MTN / Airtel / Zamtel) enabled by `PAYMENT_CHARGE_URL` + `PAYMENT_API_KEY`. Webhooks: `POST /api/payments/<provider>` signed with HMAC-SHA256 (`PAYMENT_WEBHOOK_SECRET`). The aggregator request/response shape must be adapted to the chosen provider.

## Web3 (NEAR)

- **Wallet sign-in** (`/api/auth/near/start`): MyNearWallet signs a NEP-413 message bound to a one-time nonce, the `NEAR_SIGNIN_RECIPIENT` and the callback URL. The server checks the signature and that the key is a full-access key of the account, then links the wallet to the signed-in user (Profile) or creates a wallet-only account.
- **Stablecoin payments**: USDC/USDT invoices priced at the latest BoZ USD/ZMW rate. The user sends `ft_transfer` to `NEAR_MERCHANT_ACCOUNT` with the invoice reference as memo and pastes the transaction hash; the server verifies contract, recipient, memo and amount over RPC before upgrading the plan. Busongo never holds keys or funds.
- **Proofs** (`/verify/<sha256>`): saved strategies, backtest runs and the daily LASI / T-bill / USD-ZMW snapshot (`npm run ingest -- proofs`) are hashed from canonical JSON and, when `NEAR_ACCOUNT_ID`/`NEAR_PRIVATE_KEY` are set, written to NEAR Social under `<account>/busongo/proofs/<hash>`.

Check SEC Zambia and BoZ rules on virtual assets before enabling stablecoin payments on mainnet.
