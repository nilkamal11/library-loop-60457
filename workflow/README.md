# Reproducing the calendar checks

I use R to check the saved calendar independently of the JavaScript and TypeScript collectors. The script reads a fixed public sample, so the results can be verified without browsing event sites or signing in.

Install `jsonlite` once from the R console if needed.

```r
install.packages("jsonlite", repos = "https://cloud.r-project.org")
```

Run `Rscript check_calendar.R` in this directory. The script recreates the five CSV files in [output](output).

## Inputs

| File | What it contains |
|---|---|
| [calendar.json.gz](input/calendar.json.gz) | Compressed public event fields from a 60-day calendar response. R reads this file directly. |
| [sources.csv](input/sources.csv) | Source identifiers, names, categories and collection methods. |
| [feed_check.json](input/feed_check.json) | Counts and source status from the structured collection. |
| [browser_checks.csv](input/browser_checks.csv) | The browser collector’s outcome for each library. |
| [previous_counts.csv](input/previous_counts.csv) | Earlier availability and event counts restricted to the days shared by the two snapshots. |

## Checks

The unit of observation is one scheduled session. An event identifier and local start time identify a session together. Recurring workshops at different times count separately. The script checks that every session matches exactly one source, belongs in the saved window and falls within the distance limit. It also reconciles the feed and browser receipts with the combined response.

The [comparison](output/source_changes.csv) uses only dates common to both windows. A source with at least five previously saved sessions is flagged if its count falls by half or more. Availability changes are tested separately. If an organizer stops responding, its earlier listings can remain visible.

The [family search](output/family_example.csv) uses day 16 of the sample and a five-mile radius with teen-only programs hidden. Times are local to Chicago. These are saved listings, so follow the organizer links to check availability.

The assertions at the end refer to this specific sample. Updating the sample requires new inputs and a fresh reconciliation of the expected counts.

## How much can one source change the totals?

Run `Rscript source_mix.R` in this folder to run all five checks above and write three more tables. The [script](source_mix.R) holds dates constant and splits the change by source.

- [Comparison](output/comparison.csv) shows the overall change, the source with the largest absolute change and all remaining sources together.
- [Source mix](output/source_mix.csv) shows what the net change would be after subtracting each source’s assigned listings from both totals. This arithmetic does not rerun the original duplicate matching. A listing could appear under a different source if the calendar were collected again.
- [Unchanged counts after failure](output/unchanged_after_failure.csv) identifies sources that stopped responding while the positive count of saved listings stayed the same.

In this sample, KiddoChicago accounts for 86.6% of the net increase. The other sources together account for 165 more listings. Two sources stopped responding even though their counts held steady at ten and two.
