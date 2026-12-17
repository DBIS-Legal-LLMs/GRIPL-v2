package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import kotlin.math.sqrt

/** Values contributed by one test case to a dataset statistics column. */
data class TestCaseStatistics(
    val language: String?,
    val structure: BpmnStructureCounts,
    val labels: ActivityLabelCounts
)

/** Sum, mean and sample standard deviation of a count across test cases. */
data class CountSummary(
    val total: Long,
    val mean: Double?,
    val standardDeviation: Double?
) {
    companion object {
        fun from(values: List<Int>): CountSummary {
            if (values.isEmpty()) return CountSummary(0L, null, null)

            val total = values.sumOf { it.toLong() }
            val mean = total.toDouble() / values.size
            val standardDeviation = if (values.size > 1) {
                val squaredDifferences = values.sumOf { value ->
                    val difference = value - mean
                    difference * difference
                }
                sqrt(squaredDifferences / (values.size - 1))
            } else {
                null
            }

            return CountSummary(total, mean, standardDeviation)
        }
    }
}

/** One table column for a dataset or for all test cases in the current selection. */
data class DatasetStatistics(
    val testCasesTotal: Int,
    val testCasesDe: Int,
    val testCasesEn: Int,
    val activities: CountSummary,
    val criticalActivities: CountSummary,
    val dataObjects: CountSummary,
    val dataAssociations: CountSummary,
    val events: CountSummary,
    val gateways: CountSummary,
    val pools: CountSummary,
    val lanes: CountSummary,
    val messageFlows: CountSummary,
    val annotations: CountSummary,
    val perClass: Map<GdprProcessingClass, CountSummary>
) {
    companion object {
        fun from(testCases: List<TestCaseStatistics>): DatasetStatistics {
            fun summarize(count: (TestCaseStatistics) -> Int): CountSummary =
                CountSummary.from(testCases.map(count))

            return DatasetStatistics(
                testCasesTotal = testCases.size,
                testCasesDe = testCases.count { it.language == "de" },
                testCasesEn = testCases.count { it.language == "en" },
                activities = summarize { it.structure.activities },
                criticalActivities = summarize { it.labels.criticalActivities },
                dataObjects = summarize { it.structure.dataObjects },
                dataAssociations = summarize { it.structure.dataAssociations },
                events = summarize { it.structure.events },
                gateways = summarize { it.structure.gateways },
                pools = summarize { it.structure.pools },
                lanes = summarize { it.structure.lanes },
                messageFlows = summarize { it.structure.messageFlows },
                annotations = summarize { it.structure.annotations },
                perClass = GdprProcessingClass.entries.associateWith { gdprClass ->
                    summarize { it.labels.perClass.getValue(gdprClass) }
                }
            )
        }
    }
}