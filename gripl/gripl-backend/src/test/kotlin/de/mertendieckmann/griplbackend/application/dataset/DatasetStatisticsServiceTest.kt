package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.dto.Dataset
import de.mertendieckmann.griplbackend.model.dto.EvaluationData
import de.mertendieckmann.griplbackend.repository.DatasetRepository
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

class DatasetStatisticsServiceTest {

    private val datasets = mock<DatasetRepository>()
    private val testCases = mock<EvaluationDataRepository>()
    private val service = DatasetStatisticsService(datasets, testCases)
    private val owner = "researcher-1"

    private fun dataset(id: Long, name: String) =
        Dataset(id = id, name = name, createdAt = "now", updatedAt = "now")

    private fun testCase(id: Long, datasetId: Long, activityCount: Int): EvaluationData {
        val tasks = (1..activityCount).joinToString("\n") { number ->
            """<bpmn:task id="Task_$number"/>"""
        }
        val xml = """
            <bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                              targetNamespace="http://example.org/statistics">
                <bpmn:process id="Process_1" isExecutable="false">
                    $tasks
                </bpmn:process>
            </bpmn:definitions>
        """.trimIndent()

        return EvaluationData(
            id = id,
            name = "Test case $id",
            bpmnXml = xml,
            expectedValues = emptyList(),
            datasetId = datasetId
        )
    }

    @Test
    fun `total uses all test cases from the selected datasets`() {
        whenever(datasets.getDatasetsByIdsAndOwner(listOf(1L, 2L), owner))
            .thenReturn(listOf(dataset(1, "Dataset A"), dataset(2, "Dataset B")))
        whenever(testCases.getEvaluationDataByDatasetIdsOrAllForOwner(listOf(1, 2), owner))
            .thenReturn(
                listOf(
                    testCase(id = 11, datasetId = 1, activityCount = 1),
                    testCase(id = 12, datasetId = 1, activityCount = 4),
                    testCase(id = 21, datasetId = 2, activityCount = 7)
                )
            )

        val report = service.calculate(owner, listOf(1, 2))

        assertEquals(listOf("Dataset A", "Dataset B"), report.datasets.map { it.datasetName })
        assertEquals(listOf(5L, 7L), report.datasets.map { it.statistics.activities.total })

        val total = requireNotNull(report.total)
        assertEquals(3, total.testCasesTotal)
        assertEquals(CountSummary(12L, 4.0, 3.0), total.activities)
    }

    @Test
    fun `a single empty dataset keeps its column and has no total column`() {
        whenever(datasets.getDatasetsByIdsAndOwner(listOf(1L), owner))
            .thenReturn(listOf(dataset(1, "Empty dataset")))
        whenever(testCases.getEvaluationDataByDatasetIdsOrAllForOwner(listOf(1), owner))
            .thenReturn(emptyList())

        val report = service.calculate(owner, listOf(1))

        val column = report.datasets.single()
        assertEquals("Empty dataset", column.datasetName)
        assertEquals(0, column.statistics.testCasesTotal)
        assertNull(report.total)
    }

    @Test
    fun `an unavailable dataset is rejected before loading test cases`() {
        whenever(datasets.getDatasetsByIdsAndOwner(listOf(1L, 99L), owner))
            .thenReturn(listOf(dataset(1, "My dataset")))

        val error = assertThrows(ResponseStatusException::class.java) {
            service.calculate(owner, listOf(1, 99))
        }

        assertEquals(HttpStatus.NOT_FOUND, error.statusCode)
        verifyNoInteractions(testCases)
    }
}