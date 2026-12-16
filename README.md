# Library Loop

**[Open the family calendar](https://nilkamal11.github.io/library-loop-60457/)** · [Read the case study](docs/CASE_STUDY.md) · [PDF](docs/Library_Loop.pdf) · [R script](workflow/check_calendar.R)

I kept checking the same few library websites whenever my daughter and I had a free afternoon. We live in the southwest suburbs of Chicago, where the closest program might be in the next town. I wanted to know what we could do together within a short drive, including things I wouldn’t think to search for.

I built one calendar for our family and shared it with friends in the neighborhood. Pick a day or choose **This weekend**, set a distance, and click a title for the address and signup link.

## Five choices within five miles

Here’s one day from the [saved calendar](https://nilkamal11.github.io/library-loop-60457/example/?outing=family). In the morning we could go to Sensory Playtime at Chicago Ridge Public Library or make snow globes at Little Red Schoolhouse Nature Center. The snow globe workshop required registration. That’s worth knowing before getting everyone in the car.

| Time | Miles | Activity |
|---|---:|---|
| 10 am | 3.0 | Sensory Playtime |
| 11 am | 2.8 | Snow Globes |
| 3 pm | 1.5 | Drop-In Crafternoons |
| 5 pm | 3.0 | Make and Take: Decorate a Party Hat |
| 6 pm | 3.0 | Youth BINGO |

The library listed Sensory Playtime itself. I found Snow Globes through KiddoChicago, which pointed to the Forest Preserve District of Cook County. I keep the source and organizer separate so the link takes us to the people running the event.

## What happens overnight

One check matters more to me than the total number of events. Did the sites I rely on actually respond? In the [saved source report](https://nilkamal11.github.io/library-loop-60457/example/#sources), set **Review** to **Changed status**. Two calendars stopped responding even though previously collected events were still on the list.

My nightly workflow checks **85 structured feeds** and **17 public library websites**. Together they cover 70 library sources, 16 park districts, 13 recreation and arts calendars, two nature and forest preserve sources and one family guide. The [full directory](docs/SOURCES.md) lists the collection method, result and saved count for each source.

![How the two collection methods feed the calendar and the source quality report](docs/workflow.svg)

| Step | What I check | Implementation |
|---|---|---|
| Extract | Read JSON, iCalendar, RSS and public pages. Record empty responses separately from failures. | [Feed adapters](app/api/events/route.ts) · [Browser collector](collector/run.mjs) |
| Transform | Convert times to Chicago time, check age guidance and keep distinct sessions of recurring programs. | [Normalization](collector/normalize.mjs) · [Audience rules](lib/event-audience.ts) |
| Load | Store indexed events and source outcomes in Cloudflare D1. Keep future sessions when a page scan is incomplete. | [Storage](lib/collector-db.ts) · [SQL migrations](drizzle) |
| Display | Merge the saved results, remove duplicates and filter by date, interest and distance. | [Calendar assembly](lib/calendar-merge.ts) · [React calendar](app/calendar-explorer.tsx) |
| Verify | Compare only days shared by consecutive windows. Flag changes in availability and large drops in matching listings. | [Nightly checks](scripts/audit-calendar.mjs) · [R verification](workflow/check_calendar.R) |

The collectors run at 2:15 a.m. Central. At 4:00 a.m. a second task retries unfinished work. If only the report failed, it can rebuild the report without collecting the events again. GitHub Pages publishes a checked copy of the latest schedule each morning. If validation fails, the last working calendar stays online. The [runbook](collector/RUNBOOK.md) describes the schedule, installation and recovery steps.

## Reproduce the results in R

The sample contains **2,483 saved listings**. The default view hides teen-only activities, leaving **1,928**. Of 102 sources checked, 65 responded, including 27 with no matches. The remaining 37 were unavailable. Saved listings can include previously collected sessions and schedule notices.

Run these commands from the project root with R and the `jsonlite` package installed.

```sh
cd workflow
Rscript source_mix.R
```

The [workflow guide](workflow/README.md) explains the inputs and validation rules. Inspect the [five family results](workflow/output/family_example.csv), [coverage table](workflow/output/coverage.csv), [daily totals](workflow/output/daily_counts.csv), [source counts](workflow/output/source_check.csv) or [changes by source](workflow/output/source_changes.csv) directly on GitHub.

### Why a bigger count can be misleading

Two runs covered 29 of the same days. The [number of saved listings](workflow/output/comparison.csv) for those days went from 444 to 1,677. KiddoChicago accounted for 1,068 of the 1,233 extra listings. Before calling that a busier month, I’d check what the guide covered and how many listings it shared with the other calendars.

At the same time, [two sources stopped responding](workflow/output/unchanged_after_failure.csv) while their counts stayed exactly the same. I use [this R comparison](workflow/source_mix.R) to see both changes.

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
