# Running Library Loop

## Use the calendar in a browser

[Open the calendar](https://nilkamal11.github.io/library-loop-60457/) to see the latest published events, or visit the [saved example](https://nilkamal11.github.io/library-loop-60457/example/) to follow the case study. Both include an interactive source report and work without a GitHub account.

## Publish on GitHub Pages

I use [GitHub Actions](../.github/workflows/calendar.yml) to publish after the overnight checks. The job runs at 12:23 UTC daily, on changes to the main branch and on manual runs. It reads the public 60-day feed once. Browsing the calendar sends no requests to the collectors.

For a new deployment, select GitHub Actions as the Pages source and set the repository variable `LIBRARY_LOOP_ORIGIN` to the HTTPS origin of your public calendar API. Run **Publish Library Loop** in Actions. The [publisher](../scripts/build-pages.mjs) verifies the date, event links, session keys and source counts before replacing the site. A failed check leaves the previous site online. Check the saved time and collection window on the calendar for freshness.

Only the calendar, the separate case study example and aggregate source checks go into the Pages site. The next run compares source counts across overlapping days. Running it twice on the same day preserves the earlier comparison. No database key or collector upload token is needed.

## Explore the saved example offline

Open [index.html](../index.html) in a browser after unzipping the project. It bundles the React calendar, a fixed sample and the interactive source report. Opening an organizer link requires internet access. No event sites are contacted when you filter or search.

To rebuild the example from the repository root, install Node.js 22.18 or newer and pnpm 11, then run the following.

```sh
pnpm install --frozen-lockfile
pnpm check:sample
pnpm build:example
```

The build reads the compressed public records and earlier source counts in [workflow/input](../workflow/input). It writes the offline calendar, [source directory](SOURCES.md) and [standalone report](Source_report.html). The [R checks](../workflow/README.md) independently recreate the CSV outputs.

## Run the server locally

The Vinext application uses a Cloudflare Worker with a D1 binding named `DB`. The checked-in [configuration](../wrangler.jsonc) uses a placeholder database ID for local development. No production service is selected.

1. Start the application with `pnpm dev`. Open the loopback address printed in the terminal.
2. Visit `/sources` to review the configured inputs. The calendar shows its unavailable state until a collection has been saved. Use the standalone example above to try the interface with data immediately.
3. Use `node collector/run.mjs --list-sources` to inspect the 17 browser sources without visiting their sites. The [collector runbook](../collector/RUNBOOK.md) describes a single-source dry run with an installed copy of Edge or Chrome.

The public API at `/api/calendar` reads saved records. A regular calendar visit does not start collection. All collection writes require a server secret. Keep local development secrets in ignored `.dev.vars` files or the process environment.

## Configure an independent deployment

Create a D1 database in your own Cloudflare account. In a private deployment configuration, set the Worker name and replace the placeholder database ID with the ID for that database. Keep the binding named `DB`. Review the [schema](../db/schema.ts) and [migrations](../drizzle) before applying them to an empty database.

```sh
pnpm exec wrangler d1 migrations apply DB --remote
pnpm build
pnpm exec wrangler deploy --config dist/server/wrangler.json
```

Configure `LIBRARY_LOOP_INGEST_TOKEN` as a Worker secret for the deployed service. The optional server secret `LIBRARY_LOOP_DESKTOP_TOKEN` allows separate credential rotation. The local collector uses the matching value under `LIBRARY_LOOP_INGEST_TOKEN`. Set `LIBRARY_LOOP_ORIGIN` to the deployed HTTPS origin on the collection machine. Keep secrets and account-specific configuration outside version control.

On Windows, use `pnpm collect:overnight` after configuring the collector and testing its dry run. The [PowerShell wrapper](../scripts/run-overnight-collector.ps1) coordinates the browser, feed collection and quality report. `pnpm report` checks the current saved calendar separately. It leaves local results in the ignored `collector/runs/scheduled/` directory.

## Verify a change

```sh
pnpm test:collector
pnpm test:calendar
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

[GitHub Actions](../.github/workflows/ci.yml) runs these checks on pushes and pull requests. The calendar suite also verifies the saved example. To change which events qualify, start with [audience rules](../lib/event-audience.ts). To change the roster, update the [structured feeds](../lib/source-catalog.ts) or [browser list](../collector/sources.mjs) and update the corresponding tests and sample.
