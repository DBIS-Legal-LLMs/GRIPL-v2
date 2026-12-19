# install.packages("ggplot2")

library(ggplot2)

prompt_variants <- paste0("V", 0:5)

model_metrics <- list(
  "GPT-OSS-20B" = list(
    mean = rbind(
      Precision = c(0.832, 0.812, 0.840, 0.834, 0.819, 0.833),
      Recall    = c(0.957, 0.957, 0.957, 0.948, 0.961, 0.960),
      F1        = c(0.853, 0.839, 0.866, 0.854, 0.846, 0.856)
    ),
    sd = rbind(
      Precision = c(0.247, 0.263, 0.235, 0.233, 0.252, 0.246),
      Recall    = c(0.100, 0.095, 0.096, 0.109, 0.082, 0.095),
      F1        = c(0.226, 0.241, 0.211, 0.211, 0.231, 0.226)
    )
  ),
  
  "Mistral-Medium-3.1" = list(
    mean = rbind(
      Precision = c(0.812, 0.838, 0.825, 0.820, 0.817, 0.840),
      Recall    = c(0.966, 0.974, 0.975, 0.957, 0.971, 0.986),
      F1        = c(0.853, 0.876, 0.865, 0.858, 0.859, 0.883)
    ),
    sd = rbind(
      Precision = c(0.274, 0.248, 0.263, 0.257, 0.265, 0.230),
      Recall    = c(0.151, 0.115, 0.115, 0.140, 0.130, 0.054),
      F1        = c(0.250, 0.218, 0.236, 0.226, 0.240, 0.195)
    )
  )
)

plots <- list()

for (model_name in names(model_metrics)) {
  means <- model_metrics[[model_name]]$mean
  sds <- model_metrics[[model_name]]$sd
  
  for (metric_name in rownames(means)) {
    plot_data <- data.frame(
      Prompt = factor(prompt_variants, levels = prompt_variants),
      Mean = as.numeric(means[metric_name, ]),
      SD = as.numeric(sds[metric_name, ])
    )
    
    plot <- ggplot(plot_data, aes(x = Prompt, y = Mean)) +
      geom_col(
        fill = "steelblue",
        width = 0.7
      ) +
      geom_errorbar(
        aes(
          ymin = Mean - SD,
          ymax = Mean + SD
        ),
        width = 0.15,
        linewidth = 0.7
      ) +
      geom_text(
        aes(label = sprintf("%.3f ± %.3f", Mean, SD)),
        vjust = -0.5,
        size = 3.2
      ) +
      scale_y_continuous(
        breaks = seq(0, 1, by = 0.1),
        expand = expansion(mult = c(0, 0.12))
      ) +
      coord_cartesian(ylim = c(0, 1)) +
      labs(
        title = paste(model_name, metric_name),
        x = "Prompt Variant",
        y = paste(metric_name, "(Mean ± SD)")
      ) +
      theme_minimal(base_size = 12) +
      theme(
        plot.title = element_text(face = "bold"),
        panel.grid.major.x = element_blank()
      )
    
    plot_id <- paste(model_name, metric_name, sep = "_")
    plots[[plot_id]] <- plot
    
    print(plot)
    
    filename <- paste0(
      gsub("[^A-Za-z0-9]+", "_", model_name),
      "_",
      metric_name,
      ".png"
    )
    
    ggsave(
      filename = filename,
      plot = plot,
      width = 7,
      height = 5,
      dpi = 300
    )
  }
}