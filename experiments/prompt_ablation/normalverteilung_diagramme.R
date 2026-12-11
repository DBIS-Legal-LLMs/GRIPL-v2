# install.packages("ggplot2")

library(ggplot2)

# CSV-Datei einlesen
data <- read.csv(
  "statistical-test-paired-differences.csv",
  stringsAsFactors = FALSE
)

# Struktur prüfen
str(data)
head(data)

data <- data[is.finite(data$difference), ]

# Histogramm der gepaarten Differenzen
ggplot(data, aes(x = difference)) +
  geom_histogram(
    bins = 12,
    color = "black",
    fill = "steelblue"
  ) +
  geom_vline(
    xintercept = 0,
    linetype = "dashed",
    color = "red"
  ) +
  facet_grid(metric ~ model, scales = "free_y") +
  labs(
    title = "Verteilung der gepaarten Differenzen",
    x = "Differenz: Prompt B - Prompt A",
    y = "Häufigkeit"
  ) +
  theme_minimal()

# Q-Q-Diagramm
ggplot(data, aes(sample = difference)) +
  stat_qq() +
  stat_qq_line(color = "red") +
  facet_grid(metric ~ model, scales = "free") +
  labs(
    title = "Q-Q-Diagramme der gepaarten Differenzen",
    x = "Theoretische Quantile",
    y = "Beobachtete Quantile"
  ) +
  theme_minimal()






# t-Test
library(dplyr)

data <- read.csv(
  "statistical-test-paired-differences.csv",
  stringsAsFactors = FALSE
)

data <- data %>%
  filter(
    is.finite(difference),
    !is.na(model),
    !is.na(metric)
  )

results <- data %>%
  group_by(model, metric) %>%
  group_modify(~ {
    test <- t.test(
      .x$prompt_b,
      .x$prompt_a,
      paired = TRUE
    )
    
    data.frame(
      n = sum(is.finite(.x$difference)),
      mean_difference = mean(.x$difference),
      sd_difference = sd(.x$difference),
      t_value = unname(test$statistic),
      df = unname(test$parameter),
      p_raw = test$p.value,
      ci_lower = test$conf.int[1],
      ci_upper = test$conf.int[2]
    )
  }) %>%
  ungroup()

results
