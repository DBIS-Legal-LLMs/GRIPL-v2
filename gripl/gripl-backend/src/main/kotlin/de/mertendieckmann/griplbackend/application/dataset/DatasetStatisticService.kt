package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.evaluation.classifiableElementIds
import de.mertendieckmann.griplbackend.model.dto.EvaluationData
import de.mertendieckmann.griplbackend.repository.DatasetRepository
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import io.camunda.zeebe.model.bpmn.Bpmn
import org.camunda.bpm.model.xml.ModelParseException
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Isolation
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

/** Statistics for one named dataset in the current selection. */
data class DatasetStatisticsColumn(
    val datasetId: Long,
    val datasetName: String,
    val statistics: DatasetStatistics
)

data class DatasetStatisticsReport(
    val datasets: List<DatasetStatisticsColumn>,
    val total: DatasetStatistics?
)

@Service
class DatasetStatisticsService(
    private val datasetRepository: DatasetRepository,
    private val evaluationDataRepository: EvaluationDataRepository
) {
    /**
     * A missing selection includes all datasets owned by the caller.
     * An explicit empty selection returns an empty report.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    fun calculate(
        ownerUserId: String,
        datasetIds: List<Int>? = null
    ): DatasetStatisticsReport {
        val selectedIds = datasetIds?.distinct()

        val datasets = if (selectedIds == null) {
            datasetRepository.getDatasetsByOwner(ownerUserId)
        } else {
            val ownedDatasets = datasetRepository.getDatasetsByIdsAndOwner(
                selectedIds.map { it.toLong() },
                ownerUserId
            )
            if (ownedDatasets.size != selectedIds.size) {
                throw ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "One or more selected datasets could not be found."
                )
            }
            ownedDatasets.sortedBy { it.id }
        }

        if (datasets.isEmpty()) {
            return DatasetStatisticsReport(emptyList(), null)
        }

        val testCases = evaluationDataRepository.getEvaluationDataByDatasetIdsOrAllForOwner(
            selectedIds.orEmpty(),
            ownerUserId
        )
        val casesByDataset = testCases.groupBy(
            keySelector = { it.datasetId },
            valueTransform = { calculateTestCase(it) }
        )

        val columns = datasets.map { dataset ->
            DatasetStatisticsColumn(
                datasetId = dataset.id,
                datasetName = dataset.name,
                statistics = DatasetStatistics.from(casesByDataset[dataset.id].orEmpty())
            )
        }

        val total = if (columns.size > 1) {
            DatasetStatistics.from(casesByDataset.values.flatten())
        } else {
            null
        }

        return DatasetStatisticsReport(columns, total)
    }

    private fun calculateTestCase(testCase: EvaluationData): TestCaseStatistics {
        val model = try {
            Bpmn.readModelFromStream(testCase.bpmnXml.byteInputStream())
        } catch (exception: ModelParseException) {
            throw ResponseStatusException(
                HttpStatus.UNPROCESSABLE_CONTENT,
                "Cannot calculate statistics for test case ${testCase.id}: its BPMN XML could not be parsed.",
                exception
            )
        }

        return TestCaseStatistics(
            language = testCase.language,
            structure = BpmnStructureCounts.from(model),
            labels = ActivityLabelCounts.from(
                activityIds = classifiableElementIds(model, activitiesOnly = true),
                expectedValues = testCase.expectedValues
            )
        )
    }
}