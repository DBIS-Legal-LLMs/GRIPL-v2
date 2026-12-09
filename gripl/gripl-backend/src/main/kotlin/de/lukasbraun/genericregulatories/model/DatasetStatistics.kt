package de.lukasbraun.genericregulatories.model

data class DatasetStatistics(
    val datasetId: Long,
    val testCaseCount: Int,
    val activityCount: Int,
    val labeledProcessElementCount: Int
)
