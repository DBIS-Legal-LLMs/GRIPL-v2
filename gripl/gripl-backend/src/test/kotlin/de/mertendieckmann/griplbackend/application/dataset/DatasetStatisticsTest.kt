package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class DatasetStatisticsTest {

    private fun testCase(
        language: String,
        activities: Int,
        collectionActivities: Int = 0
    ): TestCaseStatistics {
        val perClass = GdprProcessingClass.entries.associateWith { gdprClass ->
            if (gdprClass == GdprProcessingClass.COLLECTION) collectionActivities else 0
        }

        return TestCaseStatistics(
            language = language,
            structure = BpmnStructureCounts(
                activities = activities,
                events = 0,
                dataObjects = 0,
                dataAssociations = 0,
                gateways = 0,
                pools = 0,
                lanes = 0,
                messageFlows = 0,
                annotations = 0
            ),
            labels = ActivityLabelCounts(
                criticalActivities = collectionActivities,
                perClass = perClass
            )
        )
    }

    @Test
    fun `summarizes all test cases in a dataset column`() {
        val result = DatasetStatistics.from(
            listOf(
                testCase("de", activities = 0),
                testCase("en", activities = 2, collectionActivities = 1),
                testCase("und", activities = 4, collectionActivities = 2)
            )
        )

        assertEquals(3, result.testCasesTotal)
        assertEquals(1, result.testCasesDe)
        assertEquals(1, result.testCasesEn)
        assertEquals(CountSummary(6L, 2.0, 2.0), result.activities)
        assertEquals(CountSummary(3L, 1.0, 1.0), result.criticalActivities)
        assertEquals(
            CountSummary(3L, 1.0, 1.0),
            result.perClass.getValue(GdprProcessingClass.COLLECTION)
        )
    }

    @Test
    fun `empty dataset has no mean or standard deviation`() {
        val result = DatasetStatistics.from(emptyList())

        assertEquals(0, result.testCasesTotal)
        assertEquals(CountSummary(0L, null, null), result.activities)
    }

    @Test
    fun `single test case has a mean and no sample standard deviation`() {
        val result = DatasetStatistics.from(listOf(testCase("en", activities = 4)))

        assertEquals(CountSummary(4L, 4.0, null), result.activities)
    }
}