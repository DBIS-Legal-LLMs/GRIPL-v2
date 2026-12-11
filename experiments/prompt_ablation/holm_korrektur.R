p_values <- c(
  "GPT_Precision_V1" = 0.012,
  "GPT_Recall_V1" = 0.966,
  "GPT_F1_V1" = 0.072,
  "GPT_Precision_V2" = 0.371,
  "GPT_Recall_V2" = 0.984,
  "GPT_F1_V2" = 0.188,
  "GPT_Precision_V3" = 0.887,
  "GPT_Recall_V3" = 0.370,
  "GPT_F1_V3" = 0.924,
  "GPT_Precision_V4" = 0.318,
  "GPT_Recall_V4" = 0.672,
  "GPT_F1_V4" = 0.585,
  "GPT_Precision_V5" = 0.948,
  "GPT_Recall_V5" = 0.736,
  "GPT_F1_V5" = 0.775,
  "Mistral_Precision_V1" = 0.101,
  "Mistral_Recall_V1" = 0.451,
  "Mistral_F1_V1" = 0.131,
  "Mistral_Precision_V2" = 0.271,
  "Mistral_Recall_V2" = 0.400,
  "Mistral_F1_V2" = 0.278,
  "Mistral_Precision_V3" = 0.563,
  "Mistral_Recall_V3" = 0.213,
  "Mistral_F1_V3" = 0.703,
  "Mistral_Precision_V4" = 0.235,
  "Mistral_Recall_V4" = 0.299,
  "Mistral_F1_V4" = 0.194,
  "Mistral_Precision_V4" = 0.099,
  "Mistral_Recall_V4" = 	0.127,
  "Mistral_F1_V4" = 0.082
)

p_values_holm <- p.adjust(p_values, method = "holm", n = 30)

data.frame(
  test = names(p_values),
  p_raw = as.numeric(p_values),
  p_holm = as.numeric(p_values_holm),
  significant = p_values_holm < 0.05
)
