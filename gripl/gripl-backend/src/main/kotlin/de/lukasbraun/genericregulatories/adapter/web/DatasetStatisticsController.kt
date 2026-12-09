package de.lukasbraun.genericregulatories.adapter.web

import de.lukasbraun.genericregulatories.model.DatasetStatistics
import de.mertendieckmann.griplbackend.application.BpmnExtractor
import de.mertendieckmann.griplbackend.repository.DatasetRepository
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import io.swagger.v3.oas.annotations.Operation
import io.swagger.v3.oas.annotations.tags.Tag
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/datasetstatistics")
@Tag(
    name = "Dataset Statistics Controller",
    description = "Provides statistics for datasets and their BPMN test cases."
)
class DatasetStatisticsController(
    private val datasetRepository: DatasetRepository,
    private val evaluationDataRepository: EvaluationDataRepository
) {
    private val log = KotlinLogging.logger { }

    @Operation(
        summary = "Get dataset statistics",
        description = "Returns test case count, process-model activity count, and labeled process element count for a dataset."
    )
    @GetMapping("/{datasetId}")
    fun getDatasetStatistics(@PathVariable datasetId: Long): ResponseEntity<DatasetStatistics> {
        if (datasetRepository.getDatasetById(datasetId) == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).build()
        }

        val testCases = evaluationDataRepository.getEvaluationDataByDatasetId(datasetId)
        val extractor = BpmnExtractor()

        var activityCount = 0
        testCases.forEach { testCase ->
            activityCount += try {
                extractor.extractBpmnElements(testCase.bpmnXml).count { it.isActivity }
            } catch (exception: Exception) {
                log.warn(exception) { "Could not parse BPMN XML for test case ${testCase.id} in dataset $datasetId" }
                0
            }
        }

        val labeledProcessElementCount = testCases.sumOf { testCase ->
            testCase.expectedValues.map { it.value }.distinct().size
        }

        return ResponseEntity.ok(
            DatasetStatistics(
                datasetId = datasetId,
                testCaseCount = testCases.size,
                activityCount = activityCount,
                labeledProcessElementCount = labeledProcessElementCount
            )
        )
    }
}
