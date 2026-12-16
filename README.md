# Library Loop

I built Library Loop so my daughter and I could find something fun to do on a free afternoon. In Chicago’s southwest suburbs, the library in the next town can be closer than the other end of our own neighborhood. I wanted to see what was happening nearby without checking a dozen different calendars. Now I share one link with friends in the neighborhood when we make plans.

**[Open the calendar](https://nilkamal11.github.io/library-loop-60457/)** · [Check source coverage](https://nilkamal11.github.io/library-loop-60457/#sources) · [Recreate the case study search](https://nilkamal11.github.io/library-loop-60457/example/)

Search by date, distance, activity or organizer. Open an event to see the time, address and registration link. No sign-in or download is needed.

[Read the case study](docs/CASE_STUDY.md) · [View the five-page PDF](docs/Library_Loop.pdf) · [Browse all 102 sources](docs/SOURCES.md) · [Review the R analysis](workflow/check_calendar.R)

[![Two calendar results showing a library play session and a snow globe workshop, including time, distance and registration information](docs/event-sample.png)](https://nilkamal11.github.io/library-loop-60457/example/)

## Try the search we used

The [main calendar](https://nilkamal11.github.io/library-loop-60457/) refreshes after the overnight collection. Check the organizer’s page for last-minute changes. I also kept the [60-day example](https://nilkamal11.github.io/library-loop-60457/example/) behind the case study so you can repeat the search even as the calendar changes.

In the [saved example](https://nilkamal11.github.io/library-loop-60457/example/), choose **Within 5 miles** and select the 16th day of the window. Five options remain, including the two above. One came directly from Chicago Ridge Public Library. The other came through KiddoChicago, which pointed us to the Forest Preserve District of Cook County. I keep the source and the organizer separate so we know where to register.

Open the [example’s source report](https://nilkamal11.github.io/library-loop-60457/example/#sources) and filter by **Changed status**. Two sources stopped responding while their saved listings stayed visible. Counting events alone would have missed both failures.

## How the calendar works

My nightly workflow checks **85 structured feeds** and **17 public library websites**. Together they cover 70 library sources, 16 park districts, 13 recreation and arts calendars, two nature and forest preserve sources and one family guide. The [full directory](docs/SOURCES.md) lists the collection method, result and saved count for each source.

![How the two collection methods feed the calendar and the source quality report](docs/workflow.svg)

| Step | What I check | Implementation |
|---|---|---|
| Extract | Read JSON, iCalendar, RSS and public pages. Record empty responses separately from failures. | [Feed adapters](app/api/events/route.ts) · [Browser collector](collector/run.mjs) |
| Transform | Convert times to Chicago time, check age guidance and keep distinct sessions of recurring programs. | [Normalization](collector/normalize.mjs) · [Audience rules](lib/event-audience.ts) |
| Load | Store indexed events and source outcomes in Cloudflare D1. Keep future sessions when a page scan is incomplete. | [Storage](lib/collector-db.ts) · [SQL migrations](drizzle) |
| Display | Merge the saved results, remove duplicates and filter by date, interest and distance. | [Calendar assembly](lib/calendar-merge.ts) · [React calendar](app/calendar-explorer.tsx) |
| Verify | Compare only days shared by consecutive windows. Flag changes in availability and large drops in matching listings. | [Nightly checks](scripts/audit-calendar.mjs) · [R verification](workflow/check_calendar.R) |

The 2:15 a.m. Central task runs the collectors. A separate 4:00 a.m. task retries unfinished work. If only the report failed, it can rebuild the report without collecting the events again. The [runbook](collector/RUNBOOK.md) describes the schedule, installation and recovery steps.

## Reproduce the results in R

The sample contains **2,483 saved listings**. The default view hides teen-only activities, leaving **1,928**. Of 102 sources checked, 65 responded, including 27 with no matches. The remaining 37 were unavailable. Saved listings can include previously collected sessions and schedule notices.

Run these commands from the project root with R and the `jsonlite` package installed.

```sh
cd workflow
Rscript check_calendar.R
```

The [workflow guide](workflow/README.md) explains the inputs and validation rules. Inspect the [five family results](workflow/output/family_example.csv), [coverage table](workflow/output/coverage.csv), [daily totals](workflow/output/daily_counts.csv), [source counts](workflow/output/source_check.csv) or [changes by source](workflow/output/source_changes.csv) directly on GitHub.

## Run the application

For an offline copy, [download the project ZIP](https://github.com/nilkamal11/library-loop-60457/archive/refs/heads/main.zip), unzip it and open **index.html**. To work on the application, use Node.js 22.18 or newer and pnpm 11.

```sh
pnpm install --frozen-lockfile
pnpm test:collector
pnpm test:calendar
pnpm build:example
pnpm dev
```

The development server uses a local database. It starts empty until you load data. See the [setup guide](docs/SETUP.md) for the local sample, deployment, authentication and verification. The [technical reference](docs/SOURCES_AND_TECH.md) covers collection limits and how source failures are handled.

## What I’m building next

I’d like Library Loop to learn from my daughter’s ratings after each outing. For example, if she loved making snow globes, a terrarium workshop might be a good suggestion because both let her build something to take home.

I’m working toward scheduled weekend suggestions and optional alerts when we’re already near a good match, even if it’s more than 25 miles from home. For programs I choose in advance, I’d also like to check for calendar conflicts, register when the organizer permits it and add confirmed bookings to my calendar. These features are still in development.
