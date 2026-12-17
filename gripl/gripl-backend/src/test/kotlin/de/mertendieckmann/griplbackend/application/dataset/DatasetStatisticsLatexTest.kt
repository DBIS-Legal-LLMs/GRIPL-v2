package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class DatasetStatisticsLatexTest {

    private val empty = DatasetStatistics.from(emptyList())
    private val first = empty.copy(testCasesTotal = 1, activities = CountSummary(2L, 2.0, null))
    private val second = empty.copy(testCasesTotal = 1, activities = CountSummary(5L, 5.0, null))
    private val total = empty.copy(testCasesTotal = 2, activities = CountSummary.from(listOf(2, 5)))

    @Test
    fun `uses report column order and prints the pooled total last`() {
        val report = DatasetStatisticsReport(
            listOf(DatasetStatisticsColumn(1, "Hospital", first), DatasetStatisticsColumn(2, "HR", second)),
            total
        )
        val tex = DatasetStatisticsLatex.render(report)

        assertTrue(tex.contains(""" & \multicolumn{2}{c}{Hospital} & \multicolumn{2}{c}{HR} & \multicolumn{2}{c}{Total} \\"""))
        assertTrue(tex.contains("""Activities (total) & 2.00 & -- & 5.00 & -- & 3.50 & 2.12 \\"""))
    }

    @Test
    fun `escapes the dataset name and keeps a single selected column`() {
        val report = DatasetStatisticsReport(listOf(DatasetStatisticsColumn(1, "R&D_50% {A}", first)), null)
        val tex = DatasetStatisticsLatex.render(report)

        assertTrue(tex.contains("""\multicolumn{2}{c}{R\&D\_50\% \{A\}}"""))
        assertFalse(tex.contains("""\multicolumn{2}{c}{Total}"""))
    }

    @Test
    fun `switches critical totals and distributions to the seven predefined classes`() {
        val stats = empty.copy(
            perClass = GdprProcessingClass.entries.associateWith {
                if (it == GdprProcessingClass.COLLECTION) CountSummary(1L, 1.0, null)
                else CountSummary(0L, 0.0, null)
            }
        )
        val report = DatasetStatisticsReport(listOf(DatasetStatisticsColumn(1, "Hospital", stats)), null)
        val overview = DatasetStatisticsLatex.render(report)
        val perClass = DatasetStatisticsLatex.render(report, perClass = true)

        assertTrue(overview.contains("Activities (critical) &"))
        assertFalse(overview.contains("COLLECTION &"))
        assertFalse(perClass.contains("Activities (critical) &"))
        for (category in GdprProcessingClass.entries) {
            assertEquals(2, perClass.lineSequence().count { it.startsWith("${category.name} &") })
        }
        assertTrue(perClass.contains("""COLLECTION & \multicolumn{2}{c}{1} \\"""))
        assertTrue(perClass.contains("""COLLECTION & 1.00 & -- \\"""))
    }

    @Test
    fun `empty selection exports a comment`() {
        val tex = DatasetStatisticsLatex.render(DatasetStatisticsReport(emptyList(), null))
        assertEquals("% No datasets selected.\n", tex)
    }
}
