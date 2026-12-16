# Library Loop | How much can one source move the total?
# Run with Rscript source_mix.R in workflow/. The five receipt checks run first.
source("check_calendar.R", encoding = "UTF-8")

# Source totals are counts of displayed sessions attributed to that source.
# This comparison holds dates constant. Removing a source here does not rerun
# upstream deduplication, so it cannot estimate unique events lost without it.
delta <- changes$current - changes$previous
net <- sum(delta)
stopifnot(net != 0, !anyNA(delta), all(changes$source_id == registry$source_id))
impact <- changes[c("source_id", "name", "previous", "current")]
impact$change <- delta
impact$net_change_without_source <- net - delta
impact$share_of_net_change_pct <- round(100 * delta / net, 2)
impact$status <- ifelse(changes$newly_unavailable, "Newly unavailable",
                 ifelse(changes$recovered, "Recovered",
                 ifelse(registry$unavailable, "Unavailable both times", "Responded both times")))
impact$same_count_after_failure <- changes$newly_unavailable & delta == 0 & changes$current > 0
impact <- impact[order(-abs(delta), impact$source_id), ]
flagged <- subset(impact, same_count_after_failure)
other <- impact[-1, ]
summary_table <- data.frame(
  scope = c("All sources", impact$name[1], "All other sources"),
  common_days = shared,
  previous = c(sum(impact$previous), impact$previous[1], sum(other$previous)),
  current = c(sum(impact$current), impact$current[1], sum(other$current))
)
summary_table$change <- summary_table$current - summary_table$previous
# Reconcile the partition. Keep the largest source and the coverage flags independent.
stopifnot(all(vapply(summary_table[3:5], function(x) x[1] == x[2] + x[3], logical(1))),
          impact$source_id[1] == "kiddo-chicago", impact$change[1] == 1068L,
          impact$net_change_without_source[1] == 165L, sum(impact$change) == 1233L,
          shared == 29L, nrow(flagged) == 2L, sum(flagged$current) == 12L)
save_csv(summary_table, "comparison.csv")
save_csv(impact, "source_mix.csv")
save_csv(flagged, "unchanged_after_failure.csv")
print(summary_table, row.names = FALSE)
message(sprintf("%s accounts for %.1f%% of the net change in saved listings.",
                impact$name[1], impact$share_of_net_change_pct[1]))
