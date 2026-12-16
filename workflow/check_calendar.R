# Library Loop | Reconcile the source directory with a saved calendar
# Run from workflow/ with Rscript check_calendar.R after installing jsonlite.
# The live collectors already normalized and merged the events in this saved response.
if (!requireNamespace("jsonlite", quietly = TRUE)) stop("Install the jsonlite package first.")
payload <- gzfile("input/calendar.json.gz", open = "rt", encoding = "UTF-8")
run <- tryCatch(jsonlite::fromJSON(paste(readLines(payload, warn = FALSE), collapse = "\n")),
                finally = close(payload))
registry <- read.csv("input/sources.csv", colClasses = "character", fileEncoding = "UTF-8")
status <- run$status
events <- run$events
days <- seq(as.Date(run$window$start), as.Date(run$window$end), by = "day")

# One row represents a session. Some recurring programs reuse the same source ID.
# Keep distinct start times. Stop if two rows under the same key disagree.
events <- unique(events)
stopifnot(!anyDuplicated(events[c("id", "startLocal")]),
          !anyNA(events$id), all(nzchar(events$id)), !anyNA(events$teenOnly),
          all(substr(events$startLocal, 1, 10) == events$dateKey),
          all(events$dateKey %in% as.character(days)),
          all(is.finite(events$distance) & events$distance >= 0 & events$distance <= 15),
          length(days) == run$window$days, !anyDuplicated(registry$source_id),
          !anyDuplicated(registry$name), nrow(registry) == status$attempted)

# Match the source that actually supplied each row. A guide can list many organizers.
# Browser records add a collector prefix. Inspect unknown or ambiguous matches.
ids <- sub("^collector-", "", events$id)
hits <- outer(ids, paste0(registry$source_id, "-"), startsWith)
if (any(rowSums(hits) != 1L)) stop("Review unmatched or ambiguous source identifiers.")
src <- max.col(hits, ties.method = "first")
stopifnot(all(events$sourceKind == registry$kind[src]),
          all(c(status$failedSources, status$retainedSources) %in% registry$name))
registry$unavailable <- registry$name %in% status$failedSources
registry$partial_or_retained <- registry$name %in% status$retainedSources
registry$saved_listings <- tabulate(src, nbins = nrow(registry))
# Availability flags can overlap. A failed source can still have saved listings.
stopifnot(sum(registry$unavailable) == status$failed,
          sum(registry$partial_or_retained) == status$retained,
          status$connected + status$failed == status$attempted,
          sum(registry$saved_listings) == nrow(events))

# Reconcile the two collection methods using separate receipts for this run.
# Empty is a subset of responded. A failure or block is counted as unavailable.
feeds <- jsonlite::read_json("input/feed_check.json", simplifyVector = TRUE)
pages <- read.csv("input/browser_checks.csv", fileEncoding = "UTF-8", stringsAsFactors = FALSE)
stopifnot(identical(feeds$updatedAt, run$updatedAt),
          identical(feeds$window, run$window),
          !anyDuplicated(pages$source_id),
          setequal(pages$source_id, registry$source_id[registry$collection == "browser"]),
          all(pages$outcome %in% c("success", "empty", "failed", "blocked")))
failed_pages <- pages$source_id[pages$outcome %in% c("blocked", "failed")]
stopifnot(setequal(c(feeds$sourceStatus$failedSources,
                     registry$name[registry$source_id %in% failed_pages]), status$failedSources))
totals <- function(x) c(x$attempted, x$connected, x$empty, x$failed)
page_counts <- c(nrow(pages), nrow(pages) - length(failed_pages),
                 sum(pages$outcome == "empty"), length(failed_pages))
stopifnot(all(totals(feeds$sourceStatus) + page_counts == totals(status)))
audit <- rbind(totals(feeds$sourceStatus), page_counts, totals(status))
colnames(audit) <- c("attempted", "responded", "no_matches", "unavailable")
coverage <- data.frame(method = c("Structured feeds", "Library websites", "Total"), audit)

# Match the public page defaults. Preserve notices on cancelled or changed sessions.
notice <- events$scheduleNotice
notice[is.na(notice)] <- ""
agenda <- data.frame(
  date = events$dateKey, start = events$startLocal,
  time = ifelse(events$allDay, "All day", substr(events$startLocal, 12, 16)),
  title = trimws(events$title), organizer_label = events$source,
  source_id = registry$source_id[src], collection = registry$collection[src],
  audience = events$ages, teen_only = events$teenOnly, miles = events$distance,
  activity = events$category, notice = notice, url = events$url
)
agenda <- agenda[order(agenda$start, agenda$miles, agenda$title, method = "radix"), ]
default <- subset(agenda, !teen_only & miles <= 15)
example <- subset(default, date == as.character(days[16]) & miles <= 5)
count_by_day <- function(dates) tabulate(match(dates, as.character(days)), nbins = length(days))
daily <- data.frame(date = as.character(days), all_listings = count_by_day(agenda$date),
                    default_listings = count_by_day(default$date))

# Compare only days covered by both runs. A retained listing can mask a failure.
prior <- read.csv("input/previous_counts.csv", stringsAsFactors = FALSE)
stopifnot(!anyDuplicated(prior$source_id), setequal(prior$source_id, registry$source_id))
prior <- prior[match(registry$source_id, prior$source_id), ]
shared <- unique(prior$overlap_days)
stopifnot(length(shared) == 1L, shared >= 1L, shared <= length(days))
overlap <- events$dateKey %in% as.character(head(days, shared))
current <- tabulate(src[overlap], nbins = nrow(registry))
changes <- data.frame(source_id = registry$source_id, name = registry$name,
                      previous = prior$listings, current = current,
                      newly_unavailable = !prior$unavailable & registry$unavailable,
                      recovered = prior$unavailable & !registry$unavailable,
                      volume_drop = prior$listings >= 5L & current <= prior$listings / 2)
stopifnot(sum(changes$newly_unavailable) == 2L, sum(changes$recovered) == 0L,
          sum(changes$previous) == 444L, sum(changes$current) == 1677L)

# Reconcile the review copy against the saved run and the visible calendar.
# These checks apply to this capture only. Future calendars will have different totals.
stopifnot(nrow(agenda) == 2483L, nrow(default) == 1928L, nrow(example) == 5L,
          sum(agenda$collection == "feed") == 2474L,
          sum(agenda$collection == "browser") == 9L,
          nrow(daily) == 60L, sum(daily$all_listings > 0) == 60L,
          sum(daily$default_listings) == nrow(default),
          sum(registry$unavailable) == 37L, sum(registry$partial_or_retained) == 7L)
dir.create("output", showWarnings = FALSE)
save_csv <- function(x, name) {
  write.csv(x, file.path("output", name), row.names = FALSE, na = "", fileEncoding = "UTF-8")
}
save_csv(registry, "source_check.csv")
save_csv(coverage, "coverage.csv")
save_csv(daily, "daily_counts.csv")
save_csv(example, "family_example.csv")
save_csv(changes, "source_changes.csv")
message(sprintf("Checked %d sources and %d listings. Default view: %d. Family search: %d.",
                nrow(registry), nrow(agenda), nrow(default), nrow(example)))
