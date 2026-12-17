package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import java.util.Locale

/** Renders a LaTeX table from the same statistics report used by the dashboard. */
object DatasetStatisticsLatex {

    fun render(report: DatasetStatisticsReport, perClass: Boolean = false): String {
        if (report.datasets.isEmpty()) return "% No datasets selected.\n"

        val columns = buildList {
            report.datasets.forEach { add(it.datasetName to it.statistics) }
            report.total?.let { add("Total" to it) }
        }

        val criticalRows: List<Pair<String, (DatasetStatistics) -> CountSummary>> =
            if (perClass) GdprProcessingClass.entries.map { category ->
                category.name to { stats: DatasetStatistics -> stats.perClass.getValue(category) }
            } else listOf("Activities (critical)" to DatasetStatistics::criticalActivities)

        return buildString {
            fun row(label: String, cells: List<String>) {
                appendLine((listOf(label) + cells).joinToString(" & ") + " \\\\")
            }

            fun totals(label: String, value: (DatasetStatistics) -> Number) {
                row(label, columns.map { (_, stats) -> span(value(stats).toString()) })
            }

            fun distribution(label: String, value: (DatasetStatistics) -> CountSummary) {
                row(label, columns.flatMap { (_, stats) ->
                    val summary = value(stats)
                    listOf(format(summary.mean), format(summary.standardDeviation))
                })
            }

            appendLine("\\begin{tabular}{l${"rr".repeat(columns.size)}}")
            appendLine("\\hline")
            row("", columns.map { (name, _) ->
                val title = escape(name)
                if (name.length <= 16) {
                    span(title)
                } else {
                    span("\\parbox[b]{2.6cm}{\\centering $title}")
                }
            })
            appendLine("\\hline")
            totals("Test cases (total)", DatasetStatistics::testCasesTotal)
            totals("Test cases (de)", DatasetStatistics::testCasesDe)
            totals("Test cases (en)", DatasetStatistics::testCasesEn)
            totals("Activities") { it.activities.total }
            for ((label, count) in criticalRows) totals(label) { count(it).total }

            appendLine("\\hline")
            row("", columns.flatMap { listOf("Mean", "SD") })
            appendLine("\\hline")
            distribution("Activities (total)", DatasetStatistics::activities)
            for ((label, count) in criticalRows) distribution(label, count)
            distribution("Data objects", DatasetStatistics::dataObjects)
            distribution("Data associations", DatasetStatistics::dataAssociations)
            distribution("Events", DatasetStatistics::events)
            distribution("Gateways", DatasetStatistics::gateways)
            distribution("Pools", DatasetStatistics::pools)
            distribution("Lanes", DatasetStatistics::lanes)
            distribution("Message flows", DatasetStatistics::messageFlows)
            distribution("Annotations", DatasetStatistics::annotations)
            appendLine("\\hline")
            appendLine("\\end{tabular}")
        }
    }

    private fun span(text: String): String = "\\multicolumn{2}{c}{$text}"

    private fun format(value: Double?): String =
        value?.let { String.format(Locale.ROOT, "%.2f", it) } ?: "--"

    /** Treat user-provided dataset names as plain text in a LaTeX cell. */
    private fun escape(text: String): String = buildString {
        for (ch in text) {
            when (ch) {
                '&', '%', '$', '#', '_', '{', '}' -> append('\\').append(ch)
                '\\' -> append("\\textbackslash{}")
                '~' -> append("\\textasciitilde{}")
                '^' -> append("\\textasciicircum{}")
                else -> append(if (ch.isWhitespace() || ch.isISOControl()) ' ' else ch)
            }
        }
    }
}
