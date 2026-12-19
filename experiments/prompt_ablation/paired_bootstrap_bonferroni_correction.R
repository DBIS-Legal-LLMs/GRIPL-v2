# install.packages(c("dplyr", "purrr"))

library(dplyr)
library(purrr)

set.seed(12345)

R <- 10000
alpha <- 0.05

prompt_a <- "V0"
prompt_variants <- paste0("V", 1:5)
prompts <- c(prompt_a, prompt_variants)
metrics <- c("Precision", "Recall", "F1")

# Dateipfade anpassen
csv_files <- c(
  V1 = "raw-confusion-counts-V1.csv",
  V2 = "raw-confusion-counts-V2.csv",
  V3 = "raw-confusion-counts-V3.csv",
  V4 = "raw-confusion-counts-V4.csv",
  V5 = "raw-confusion-counts-V5.csv"
)

# ------------------------------------------------------------
# CSV-Dateien zusammenführen
# ------------------------------------------------------------

required_columns <- c(
  "model", "run", "test_case", "prompt", "tp", "fp", "fn"
)

read_bootstrap_csv <- function(path) {
  data <- read.csv(
    path,
    stringsAsFactors = FALSE,
    check.names = FALSE
  )
  
  missing_columns <- setdiff(required_columns, names(data))
  
  if (length(missing_columns) > 0) {
    stop(
      "Fehlende Spalten in ", path, ": ",
      paste(missing_columns, collapse = ", ")
    )
  }
  
  data[, required_columns]
}

raw_data <- map_dfr(csv_files, read_bootstrap_csv) %>%
  mutate(
    model = as.character(model),
    run = as.integer(run),
    test_case = as.integer(test_case),
    prompt = sub("\\s.*$", "", trimws(as.character(prompt))),
    tp = as.numeric(tp),
    fp = as.numeric(fp),
    fn = as.numeric(fn)
  ) %>%
  filter(prompt %in% prompts)

if (any(!complete.cases(raw_data))) {
  stop("Die CSV-Daten enthalten fehlende Werte.")
}

# V0 ist in allen fünf CSV-Dateien enthalten.
# Identische V0-Zeilen werden deshalb dedupliziert.
duplicate_check <- raw_data %>%
  group_by(model, run, test_case, prompt) %>%
  summarise(
    n_tp = n_distinct(tp),
    n_fp = n_distinct(fp),
    n_fn = n_distinct(fn),
    .groups = "drop"
  ) %>%
  filter(n_tp > 1 | n_fp > 1 | n_fn > 1)

if (nrow(duplicate_check) > 0) {
  stop("Widersprüchliche Konfusionswerte für denselben Schlüssel gefunden.")
}

raw_data <- raw_data %>%
  distinct(model, run, test_case, prompt, tp, fp, fn)

models <- sort(unique(raw_data$model))
runs <- sort(unique(raw_data$run))

# ------------------------------------------------------------
# Gemeinsame Testfallbasis bestimmen
# ------------------------------------------------------------

expected_rows_per_test_case <-
  length(models) * length(runs) * length(prompts)

complete_test_cases <- raw_data %>%
  distinct(model, run, test_case, prompt) %>%
  count(test_case, name = "n_rows") %>%
  filter(n_rows == expected_rows_per_test_case) %>%
  pull(test_case)

if (length(complete_test_cases) < 2) {
  stop("Es gibt weniger als zwei vollständige Testfälle.")
}

raw_data <- raw_data %>%
  filter(test_case %in% complete_test_cases)

message(
  "Gemeinsame Testfallbasis: ",
  length(complete_test_cases),
  " Testfälle"
)

message(
  "Modelle: ", paste(models, collapse = ", "),
  " | Runs: ", paste(runs, collapse = ", ")
)


case_ids <- sort(unique(raw_data$test_case))

make_key <- function(model, run, prompt) {
  paste(model, run, prompt, sep = "::")
}

count_lookup <- list()

for (model_name in models) {
  for (run_number in runs) {
    for (prompt_name in prompts) {
      subset_data <- raw_data %>%
        filter(
          model == model_name,
          run == run_number,
          prompt == prompt_name
        )
      
      row_order <- match(case_ids, subset_data$test_case)
      
      if (any(is.na(row_order))) {
        stop("Unvollständige Daten im Lookup gefunden.")
      }
      
      subset_data <- subset_data[row_order, ]
      
      count_lookup[[make_key(model_name, run_number, prompt_name)]] <-
        as.matrix(subset_data[, c("tp", "fp", "fn")])
    }
  }
}

# ------------------------------------------------------------
# Mikro-Metriken
# ------------------------------------------------------------

calculate_metric <- function(counts, weights, metric) {
  sums <- as.numeric(crossprod(weights, counts))
  
  tp <- sums[1]
  fp <- sums[2]
  fn <- sums[3]
  
  if (metric == "Precision") {
    denominator <- tp + fp
    
    if (denominator == 0) {
      return(0)
    }
    
    return(tp / denominator)
  }
  
  if (metric == "Recall") {
    denominator <- tp + fn
    
    if (denominator == 0) {
      return(0)
    }
    
    return(tp / denominator)
  }
  
  if (metric == "F1") {
    denominator <- 2 * tp + fp + fn
    
    if (denominator == 0) {
      return(0)
    }
    
    return(2 * tp / denominator)
  }
  
  stop("Unbekannte Metrik: ", metric)
}

# ------------------------------------------------------------
# 30 Vergleiche definieren
# ------------------------------------------------------------

hypotheses <- expand.grid(
  model = models,
  metric = metrics,
  prompt_b = prompt_variants,
  stringsAsFactors = FALSE
) %>%
  mutate(
    prompt_a = prompt_a
  ) %>%
  select(model, metric, prompt_a, prompt_b) %>%
  arrange(model, metric, prompt_b)

number_of_tests <- nrow(hypotheses)

message(
  "Anzahl simultan korrigierter Vergleiche: ",
  number_of_tests
)

if (number_of_tests != 30) {
  warning(
    "Es werden nicht genau 30 Vergleiche durchgeführt. ",
    "Die Anzahl ergibt sich aus der tatsächlichen Anzahl der Modelle."
  )
}

# ------------------------------------------------------------
# Statistik für eine Bootstrap-Stichprobe berechnen
# ------------------------------------------------------------

calculate_all_differences <- function(weights) {
  differences <- numeric(number_of_tests)
  
  for (i in seq_len(number_of_tests)) {
    hypothesis <- hypotheses[i, ]
    
    run_values_a <- vapply(runs, function(run_number) {
      counts <- count_lookup[[
        make_key(
          hypothesis$model,
          run_number,
          hypothesis$prompt_a
        )
      ]]
      
      calculate_metric(
        counts = counts,
        weights = weights,
        metric = hypothesis$metric
      )
    }, numeric(1))
    
    run_values_b <- vapply(runs, function(run_number) {
      counts <- count_lookup[[
        make_key(
          hypothesis$model,
          run_number,
          hypothesis$prompt_b
        )
      ]]
      
      calculate_metric(
        counts = counts,
        weights = weights,
        metric = hypothesis$metric
      )
    }, numeric(1))
    
    # Mittelwert der Mikro-Metriken über die Runs
    metric_a <- mean(run_values_a)
    metric_b <- mean(run_values_b)
    
    # Differenz: Prompt B - Prompt A
    differences[i] <- metric_b - metric_a
  }
  
  differences
}

# Beobachtete Differenzen mit allen ursprünglichen Testfällen
observed_weights <- rep(1, length(case_ids))
observed_differences <- calculate_all_differences(observed_weights)

# ------------------------------------------------------------
# Gepaarter Bootstrap
# ------------------------------------------------------------

bootstrap_differences <- matrix(
  NA_real_,
  nrow = R,
  ncol = number_of_tests
)

for (b in seq_len(R)) {
  sampled_indices <- sample.int(
    length(case_ids),
    size = length(case_ids),
    replace = TRUE
  )
  
  # Gewicht jedes Testfalls im Bootstrap-Sample
  weights <- tabulate(
    sampled_indices,
    nbins = length(case_ids)
  )
  
  bootstrap_differences[b, ] <-
    calculate_all_differences(weights)
}

colnames(bootstrap_differences) <- paste(
  hypotheses$model,
  hypotheses$metric,
  hypotheses$prompt_b,
  sep = "::"
)

# ------------------------------------------------------------
# Bonferroni-korrigierte Bootstrap-Konfidenzintervalle
# ------------------------------------------------------------

# Für ein gemeinsames Fehlerniveau von alpha wird alpha auf alle Tests verteilt.
bonferroni_tail_probability <- alpha / (2 * number_of_tests)
bonferroni_confidence_level <- 1 - alpha / number_of_tests

# Bonferroni-korrigierte perzentil Bootstrap-Intervalle.
ci_lower <- vapply(
  seq_len(number_of_tests),
  function(i) {
    unname(quantile(
      bootstrap_differences[, i],
      probs = bonferroni_tail_probability,
      na.rm = TRUE
    ))
  },
  numeric(1)
)

ci_upper <- vapply(
  seq_len(number_of_tests),
  function(i) {
    unname(quantile(
      bootstrap_differences[, i],
      probs = 1 - bonferroni_tail_probability,
      na.rm = TRUE
    ))
  },
  numeric(1)
)

# ------------------------------------------------------------
# Ausgabe: korrigierte Konfidenzintervalle
# ------------------------------------------------------------

confidence_intervals <- hypotheses %>%
  mutate(
    ci_lower,
    ci_upper
  ) %>%
  select(
    model,
    metric,
    prompt_a,
    prompt_b,
    ci_lower,
    ci_upper
  )

confidence_intervals

write.csv(
  confidence_intervals,
  "bonferroni-bootstrap-confidence-intervals.csv",
  row.names = FALSE
)

message(
  "Bonferroni-korrigiertes Konfidenzniveau je Intervall: ",
  round(bonferroni_confidence_level * 100, 4), "%"
)

message(
  "Ergebnis gespeichert als: ",
  "bonferroni-bootstrap-confidence-intervals.csv"
)