# Library Loop

_A personal project for my family and friends in the neighborhood_

[Open the calendar](https://nilkamal11.github.io/library-loop-60457/)   •   [Browse all 102 sources](https://github.com/nilkamal11/library-loop-60457/blob/main/docs/SOURCES.md)   •   [View the code on GitHub](https://github.com/nilkamal11/library-loop-60457)

## Why I built it

Whenever my daughter and I had a free afternoon, I’d check the same few library websites. What were we missing a couple of miles away? In Chicago’s southwest suburbs, a library in the next town can be closer than our own.

I wanted to find things we’d enjoy doing together, especially activities I wouldn’t think to search for by name. I put the local calendars in one place and now share the link with friends in the neighborhood.

## Five options within five miles

On one day we could have gone to Sensory Playtime at Chicago Ridge Public Library or made snow globes at Little Red Schoolhouse Nature Center. The second outing required registration. That little bit of information can change our plans.

| Time | Miles | Activity |
|---|---:|---|
| 10 am | 3.0 | Sensory Playtime |
| 11 am | 2.8 | Snow Globes |
| 3 pm | 1.5 | Drop-In Crafternoons |
| 5 pm | 3.0 | Make and Take: Decorate a Party Hat |
| 6 pm | 3.0 | Youth BINGO |

> [Open this day in the calendar](https://nilkamal11.github.io/library-loop-60457/example/?outing=family) to see the five listings and their original sources.

We can look 7, 30 or 60 days ahead, or just check the weekend. The distances are estimates from ZIP 60457. I include family programs and activities open to children ages 7 to 16. Teen-only listings have a separate switch.

I display “No signup listed” and “Drop-in” separately. The first means I couldn’t confirm the requirement. The second means the organizer says we can walk in. I keep the original link on each listing so we can double-check before heading out.

---

## From 102 sources to one calendar

I check [102 public sources](https://github.com/nilkamal11/library-loop-60457/blob/main/docs/SOURCES.md) for activities near home. A library may post a program on its own calendar, while a neighborhood guide may list the same event alongside programs from other towns. I keep track of where I found each listing and who actually runs it.

| Source type | Count | Examples from my list |
| --- | ---: | --- |
| Libraries | 70 | Chicago Ridge Public Library, Bellwood Public Library |
| Park districts | 16 | Oak Lawn Park District, Chicago Park District |
| Recreation and arts | 13 | Evergreen Park Recreation, Beverly Arts Center |
| Nature and preserves | 2 | Lake Katherine Nature Center, Forest Preserves of Cook County |
| Family guides | 1 | KiddoChicago |

### How the nightly ETL workflow fits together

I extract events from two kinds of sources, transform them into a common format and load the results into a database. That gives me two views of the same work. My family sees activities we can attend, and I see which calendars need attention.

![ETL workflow from 17 library sites and 85 feeds through normalization and storage to the calendar and quality checks](workflow.svg)

> The two collectors run separately. The solid arrows follow event data. The dashed arrows show how I use the source checks to investigate problems.

---

## How I turn listings into events

The two cards above came from different places. Chicago Ridge Public Library supplied “Sensory Playtime” through its own feed. I found “Snow Globes” through KiddoChicago, but the Forest Preserve District of Cook County runs the program. Keeping both names lets me trace the data and send my family to the right place to register.

### Extract the schedules

**Structured feeds.** I wrote [TypeScript adapters](https://github.com/nilkamal11/library-loop-60457/blob/main/app/api/events/route.ts) for JSON APIs, iCalendar feeds and RSS. The hosted service checks up to five feeds at a time. I record the outcome, event count, latest event date and any error for each source. A feed can still respond even after it stops listing future programs.

**Library websites.** Where a reliable feed is unavailable, my [Playwright collector](https://github.com/nilkamal11/library-loop-60457/blob/main/collector/run.mjs) opens the public calendar, reads structured event metadata (JSON-LD) and extracts dates, titles and links from the page. It sets ambiguous entries aside for review and stops if a site disallows collection or requires a login or challenge.

### Transform the records

**One row represents one scheduled session.** I convert times to Chicago time, distinguish all-day events from timed sessions and keep the venue, registration status, source identifier and original link. Two sessions of the same workshop at different times stay separate.

**Check the audience.** A title such as “Art Workshop” tells me little about who can attend. I look for an age range, a grade level or evidence that the event is for children or families. I leave out listings when I can’t establish who the event is for.

### Load the data and assemble the calendar

I store the feed results and browser records separately in Cloudflare D1, a SQL database. When someone opens the calendar, the API selects the saved feed results that best cover the requested dates and combines them with the browser records.

Before displaying a session, I check for duplicates using the start time, event link, normalized title and location. I prefer the organizer’s version when two sources match. React filters the saved results locally, so changing the radius doesn’t trigger another 102 requests.

[Feed definitions](https://github.com/nilkamal11/library-loop-60457/blob/main/lib/source-catalog.ts)   •   [Audience rules](https://github.com/nilkamal11/library-loop-60457/blob/main/lib/event-audience.ts)   •   [Duplicate matching](https://github.com/nilkamal11/library-loop-60457/blob/main/lib/event-dedupe.ts)   •   [Calendar assembly](https://github.com/nilkamal11/library-loop-60457/blob/main/lib/calendar-merge.ts)

### If I opened the calendar to other neighborhoods

I’d start with one neighboring ZIP code. Some distances are saved relative to 60457. I’d store venue coordinates, calculate distances from the center of the selected ZIP code and add local sources. I’d collect shared calendars once and check coverage separately for each area. For now, I maintain the calendar for my family and friends in the neighborhood.

---

## Nightly updates and quality checks

Windows Task Scheduler starts a PowerShell script in my signed-in Windows session. The script can start later if my computer misses the scheduled time. I keep a separate completion record for each step so a retry can pick up where the last attempt stopped.

### What runs overnight

**2:15 a.m. Central.** The browser collector validates its batch, signs it and writes an audit file. The server checks the signature and rejects duplicate uploads. The script then requests a fresh 60-day feed collection, even if the browser step failed.

**After both collections finish.** I check the calendar that a visitor would see. The script verifies the saved date range, matches each session to exactly one source and checks for duplicate session keys, missing titles and distances outside the search radius. If the checks fail, I keep the last verified report and log the problem.

**4:00 a.m. Central.** A second task retries unfinished steps. If the collections succeeded but the report failed, it rebuilds just the report. The calendar flags partial coverage and warns when the saved data is more than 36 hours old.

### What the source report tells me

A successful run can still miss a library. I record whether each source responded, whether it returned any matching activities and whether I needed to keep earlier listings. Here’s one saved run.

| Collection method | Attempted | Responded | No matches | Unavailable |
| --- | ---: | ---: | ---: | ---: |
| Structured feeds | 85 | 50 | 14 | 35 |
| Library websites | 17 | 15 | 13 | 2 |
| Total | 102 | 65 | 27 | 37 |

The 27 sources with no matches are part of the 65 that responded. Seven sources had partial or retained data. I can filter the report to see them by name and open the original feed or webpage.

### How I spot a change worth investigating

Every refresh moves the 60-day window forward. Comparing totals alone could flag a busy weekend that simply fell off the calendar. I compare only the days covered by both runs, source by source. I flag a drop of at least half when the previous count was five or more. I also flag changes in availability, even when the listing count stays the same.

In one comparison, Northlake Public Library District still showed ten listings, and Homewood-Flossmoor Park District still showed two. Both sources had stopped responding. The saved counts looked steady because the calendar had retained the earlier events. The availability check caught what a count alone would have missed.

---

## How I investigate and fix problems

**Check the source.** I compare flagged calendars with the organizer’s listings, then check the feed error or browser audit to see what the collector missed, excluded or held for review.

**Reproduce the problem.** I rerun the source without publishing, check for changes in layout, dates or pagination, then test the revised parser. If a site blocks collection, I look for a permitted feed.

**Test the fix.** I add a regression test and check the calendar again. The [GitHub workflow](https://github.com/nilkamal11/library-loop-60457/blob/main/.github/workflows/ci.yml) runs tests, linting, type checks and a production build on pushes and pull requests.

### A change I made to protect future events

Some libraries show one month at a time. If the collector reads only the first page, replacing every saved event would erase next month’s programs. I changed the update logic to preserve later listings and flag the source. My [regression test](https://github.com/nilkamal11/library-loop-60457/blob/main/collector/tests/persistence-policy.test.mjs#L152) checks that the earlier event’s title updates, the later event stays visible and the flag remains in place.

### Reproducing our search in R

The accompanying [R script](../workflow/check_calendar.R) rebuilds the coverage table from the two collection records and matches **2,483 listings** to the source directory. Hiding teen-only events leaves **1,928**. Filtering to one day within five miles returns the **five listings** behind the example on the opening section.

Open the [saved example](https://nilkamal11.github.io/library-loop-60457/example/) in your browser to repeat our search. In the [source report](https://nilkamal11.github.io/library-loop-60457/example/#sources), select “Changed status” to see the two sources in the comparison.

> The live collectors use TypeScript and JavaScript. To repeat the offline check, install the R package jsonlite and run Rscript check_calendar.R from the workflow folder.

### What I’m building next

I’m working on a way for Library Loop to learn from my daughter’s ratings after each outing. I’d compare new event descriptions with the activities she’s rated to predict which ones she’d enjoy most. If she loves making snow globes, for example, I’d want it to suggest a terrarium workshop. Both give her a chance to build something she can take home.

**Scheduled suggestions.** I could schedule a Thursday evening push notification with three weekend ideas, each with a start time, an organizer link and a reason she might enjoy it. Her rating after the outing would help refine the next suggestions.

**Nearby alerts.** A workshop more than 25 miles from home might be five minutes away while we’re out. I’d expand coverage beyond our current 15-mile radius and let Library Loop use my phone’s location to alert me when a strong match is close enough to reach in time.

**Automatic registration and calendar sync.** Some programs fill up fast. For activities I know she’ll love, I’d give Library Loop permission to book a spot. Where the organizer allows it, the system would check my calendar for conflicts and register us as soon as signups open. Once the organizer confirms our spot, Library Loop would add the time, location and confirmation details to my calendar. If we’re waitlisted or need to finish a step ourselves, I’d get an alert instead.
