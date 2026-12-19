package de.mertendieckmann.griplbackend.evaluation
import de.mertendieckmann.griplbackend.model.evaluation.ClassificationSets
import de.mertendieckmann.griplbackend.application.BpmnExtractor
import de.mertendieckmann.griplbackend.application.PromptManagementService
import de.mertendieckmann.griplbackend.evaluation.metrics.MetricsAccumulator
import de.mertendieckmann.griplbackend.evaluation.service.Evaluator
import de.mertendieckmann.griplbackend.evaluation.service.RagasEvaluationService
import de.mertendieckmann.griplbackend.model.dto.*
import de.mertendieckmann.griplbackend.model.evaluation.EvaluationMetrics
import de.mertendieckmann.griplbackend.model.evaluation.EvaluationOutcome
import de.mertendieckmann.griplbackend.model.evaluation.RagMetrics
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import de.mertendieckmann.griplbackend.application.failure.logFailure
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import org.springframework.stereotype.Component
import java.util.concurrent.atomic.AtomicInteger
import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import de.mertendieckmann.griplbackend.model.evaluation.ClassMetrics

@Component
class EvaluationRunner(
    private val evaluationDataRepository: EvaluationDataRepository,
    private val evaluator: Evaluator,
    private val ragasEvaluationService: RagasEvaluationService,
    private val promptManagementService: PromptManagementService
) {

    private val log = KotlinLogging.logger {}
    private val bpmnExtractor = BpmnExtractor()

    @OptIn(ExperimentalCoroutinesApi::class)
    /**
     * With [resume], the test cases it lists as completed are skipped and their metrics are fed
     * into the summary first, so the summary still covers every test case.
     */
    fun run(request: EvaluationRequest, ownerUserId: String, resume: ResumeState? = null): Flow<EvaluationReport> {
        val effectiveRequest = resolveDefaultPrompt(request, ownerUserId)
        val metricsAccumulator = MetricsAccumulator()

        val activitiesOnly = resolveClassificationScope(effectiveRequest) == ClassificationScope.ACTIVITIES_ONLY
        val isBaseline = resolveIsBaseline(effectiveRequest)

        val allEntries = (if (effectiveRequest.evaluationDataIds.isNotEmpty()) {
            evaluationDataRepository.getEvaluationDataByIdsForOwner(effectiveRequest.evaluationDataIds, ownerUserId)
        } else {
            evaluationDataRepository.getEvaluationDataByDatasetIdsOrAllForOwner(effectiveRequest.datasets, ownerUserId)
        }).sortedBy { it.id }
        val completedIds = resume?.completedTestCaseIds.orEmpty()
        val entries = allEntries.filter { it.id !in completedIds }
        val totalCount = allEntries.size
        val startedCounter = AtomicInteger(totalCount - entries.size)
        val entriesFlow = flow {
            resume?.completedMetrics?.forEach { metricsAccumulator.add(it) }
            emitAll(entries.asFlow())
        }

        log.info { "Starting evaluation with endpoint=${effectiveRequest.evaluationEndpoint}; maxConcurrent=${effectiveRequest.maxConcurrent}; evaluateRag=${effectiveRequest.evaluateRag}" }

        // Labels without classes (binary / legacy labels) yield no expected classes in a multiclass evaluation
        if (effectiveRequest.evaluationEndpoint.contains("multiclass", ignoreCase = true)) {
            entries.filter { it.unclassifiedLabelCount > 0 }.forEach { entry ->
                log.warn { "Test case ${entry.id} (${entry.name}) has ${entry.unclassifiedLabelCount} label(s) without class; multiclass metrics will be distorted" }
            }
        }

        return entriesFlow
            .flatMapMerge(concurrency = effectiveRequest.maxConcurrent.coerceAtLeast(1)) { entry ->
                flow {
                    val currentNumber = startedCounter.incrementAndGet()
                    emit(buildStepInfo(entry, currentNumber, totalCount))

                    when (val outcome = evaluateSingleEntry(entry, effectiveRequest, activitiesOnly, isBaseline, ownerUserId)) {
                        is EvaluationOutcome.Error -> {
                            metricsAccumulator.addError()
                            emit(outcome.errorReport)
                        }

                        is EvaluationOutcome.Success -> {
                            metricsAccumulator.add(outcome.metrics)
                            emit(outcome.testCaseReport)
                        }
                    }
                }
            }
            .onCompletion { cause ->
                // A cancelled or failed run has no complete summary.
                if (cause == null) emit(metricsAccumulator.toSummary())
            }
    }

    private fun resolveDefaultPrompt(request: EvaluationRequest, ownerUserId: String): EvaluationRequest {
        if (request.evaluationEndpoint != "/gdpr/analysis/prompt-engineering" || request.promptConfiguration != null) {
            return request
        }

        val defaultPrompt = promptManagementService.getDefaultPromptVersion(ownerUserId)
            ?: promptManagementService.getDefaultPromptVersion()
            ?: throw IllegalStateException("No usable prompt version is available for this evaluation")
        return request.copy(
            promptConfiguration = EvaluationPromptConfiguration(promptVersionId = defaultPrompt.id)
        )
    }

    private suspend fun evaluateSingleEntry(
        entry: EvaluationData,
        evaluationRequest: EvaluationRequest,
        activitiesOnly: Boolean,
        isBaseline: Boolean,
        ownerUserId: String
    ): EvaluationOutcome = try {
        evaluateEntryOrFailFast(entry, evaluationRequest, activitiesOnly, isBaseline)
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        val failure = log.logFailure(
            "Evaluating test case",
            e,
            mapOf(
                "userId" to ownerUserId,
                "testCaseId" to entry.id,
                "datasetId" to entry.datasetId,
                "endpoint" to evaluationRequest.evaluationEndpoint,
                "model" to evaluationRequest.llmProps?.modelName
            )
        )
        EvaluationOutcome.Error(
            EvaluationReportError(
                testCaseId = entry.id,
                datasetId = entry.datasetId,
                testCaseName = entry.name ?: "Test Case ${entry.id}",
                errorMessage = failure.message,
                code = failure.code
            )
        )
    }

    private fun resolveClassificationScope(request: EvaluationRequest): ClassificationScope =
        request.promptConfiguration?.let { configuration ->
            configuration.promptVersionOverride?.classificationScope
                ?: configuration.promptVersionId
                    ?.let { promptManagementService.getPromptVersionById(it).classificationScope }
                ?: throw IllegalArgumentException(
                    "A promptVersionId or promptVersionOverride is required when prompt configuration is present"
                )
        } ?: if (request.activitiesOnly) {
            ClassificationScope.ACTIVITIES_ONLY
        } else {
            ClassificationScope.ALL_BPMN_ELEMENTS
        }

    private fun resolveIsBaseline(request: EvaluationRequest): Boolean =
        request.promptConfiguration?.let { configuration ->
            if (configuration.promptVersionOverride != null) {
                false
            } else {
                configuration.promptVersionId
                    ?.let { promptManagementService.getPromptVersionById(it).promptId == 0L }
                    ?: false
            }
        } ?: false

private suspend fun evaluateEntryOrFailFast(
    entry: EvaluationData,
    evaluationRequest: EvaluationRequest,
    activitiesOnly: Boolean,
    isBaseline: Boolean
): EvaluationOutcome {

    val expectedValues = entry.expectedValues
    val actualResult = evaluator.evaluate(entry.bpmnXml, evaluationRequest)
    val actualValues = actualResult.expectedValues

        if (evaluationRequest.evaluateRag &&
            actualResult.analysisResponse.ragPromptContext == null &&
            !isBaseline) {
            return EvaluationOutcome.Error(
                EvaluationReportError(
                    testCaseId = entry.id,
                    datasetId = entry.datasetId,
                    testCaseName = entry.name ?: "Test Case ${entry.id}",
                    errorMessage = 
                        "RAG evaluation (evaluateRag=true) was requested, but endpoint " +
                            "'${evaluationRequest.evaluationEndpoint}' returned no RAG context — the endpoint " +
                            "does not support RAG (e.g. baseline) or useRag is false. " +
                            "Disable 'Evaluate RAG Quality' or use a RAG-capable endpoint with useRag=true.",
                    code = "RAG_NOT_SUPPORTED"
                )
            )
        }

    val bpmnModel = parseBpmn(entry.bpmnXml)
    val bpmnElements = bpmnExtractor.extractBpmnElements(bpmnModel)

    // With activitiesOnly, scoring is restricted to activities
    val scopeIds: Set<String>? =
        if (activitiesOnly) {
            classifiableElementIds(
                bpmnModel,
                activitiesOnly = true
            )
        } else {
            null
        }

    val expectedActivityIds = expectedValues
        .map { it.value }
        .filter { scopeIds == null || it in scopeIds }

    val actualActivityIds = actualValues
        .map { it.value }
        .filter { scopeIds == null || it in scopeIds }

    // Display-name fallbacks for unnamed elements
    val labelOverrides = bpmnElements
        .mapNotNull { element ->
            element.derivedNameFromFlows()?.let {
                element.id to it
            }
        }
        .toMap() +
        actualResult.analysisResponse.criticalElements
            .mapNotNull { element ->
                element.name?.let {
                    element.id to it
                }
            }
            .toMap()

    val isMultiLabelEvaluation =
        evaluationRequest.evaluationEndpoint.contains(
            "multiclass",
            ignoreCase = true
        )

    val expectedComparisonValues =
        if (isMultiLabelEvaluation) {
            expectedValues
                .filter { scopeIds == null || it.value in scopeIds }
                .flatMap { expected ->
                    expected.classification.map { classification ->
                        "${expected.value}:$classification"
                    }
                }
        } else {
            expectedActivityIds
        }

    val actualComparisonValues =
        if (isMultiLabelEvaluation) {
            actualValues
                .filter { scopeIds == null || it.value in scopeIds }
                .flatMap { actual ->
                    actual.classification.map { classification ->
                        "${actual.value}:$classification"
                    }
                }
        } else {
            actualActivityIds
        }

    val classification: ClassificationSets<String> =
        computeClassificationSets(
            expectedComparisonValues,
            actualComparisonValues
        )
    val classificationIds: ClassificationSets<String> = ClassificationSets(
        truePositiveIds = classification.truePositiveIds
            .map { if (isMultiLabelEvaluation) it.substringBefore(":") else it }
            .distinct(),
        falsePositiveIds = classification.falsePositiveIds
            .map { if (isMultiLabelEvaluation) it.substringBefore(":") else it }
            .distinct(),
        falseNegativeIds = classification.falseNegativeIds
            .map { if (isMultiLabelEvaluation) it.substringBefore(":") else it }
            .distinct()
    )

    val perElementType = computePerElementTypeCounts(
        bpmnModel,
        classificationIds,
        activitiesOnly
    )

    if (
        evaluationRequest.evaluateRag &&
        actualResult.analysisResponse.ragContext.isNullOrEmpty()
        && !isBaseline
    ) {
        log.warn {
            "RAG context missing or empty -> proceeding with evaluation " +
                "but metrics might be affected for ${entry.id}"
        }
    }

    val warnings = actualResult.analysisResponse.warnings.toMutableList()

    val ragMetrics: RagMetrics? =
        if (
            evaluationRequest.evaluateRag &&
            actualActivityIds.isNotEmpty()
            && !isBaseline
        ) {
            val score = ragasEvaluationService.scoreTestCase(
                actualResult.analysisResponse,
                bpmnElements,
                scopeIds
            )
            score.warning?.let { warnings.add(it) }
            score.metrics
        } else {
            if (
                evaluationRequest.evaluateRag &&
                actualActivityIds.isEmpty()
                && !isBaseline
            ) {
                log.info {
                    "Skipping RAGAS evaluation for ${entry.id}: " +
                        "LLM returned no critical elements, nothing to score faithfulness against"
                }
            }

            null
        }

    val trueNegativesCount =
        if (isMultiLabelEvaluation) {
            0
        } else {
            computeTrueNegativesCount(
                bpmnModel = bpmnModel,
                truePositivesCount = classification.truePositiveIds.size,
                falsePositivesCount = classification.falsePositiveIds.size,
                falseNegativesCount = classification.falseNegativeIds.size,
                activitiesOnly = activitiesOnly
            )
        }

    val perClassMetrics =
        if (isMultiLabelEvaluation) {
            GdprProcessingClass.entries.associateWith { gdprClass ->
                val expectedIdsForClass =
                    expectedValues
                        .filter {
                            scopeIds == null || it.value in scopeIds
                        }
                        .filter {
                            gdprClass in it.classification
                        }
                        .map { it.value }

                val actualIdsForClass =
                    actualValues
                        .filter {
                            scopeIds == null || it.value in scopeIds
                        }
                        .filter {
                            gdprClass in it.classification
                        }
                        .map { it.value }

                val classClassification =
                    computeClassificationSets(
                        expectedIdsForClass,
                        actualIdsForClass
                    )

                val classTrueNegatives =
                    computeTrueNegativesCount(
                        bpmnModel = bpmnModel,
                        truePositivesCount =
                            classClassification.truePositiveIds.size,
                        falsePositivesCount =
                            classClassification.falsePositiveIds.size,
                        falseNegativesCount =
                            classClassification.falseNegativeIds.size,
                        activitiesOnly =
                            activitiesOnly
                    )

                ClassMetrics(
                    truePositives =
                        classClassification.truePositiveIds.size,
                    falsePositives =
                        classClassification.falsePositiveIds.size,
                    falseNegatives =
                        classClassification.falseNegativeIds.size,
                    trueNegatives = classTrueNegatives
                )
            }
        } else {
            emptyMap()
        }

    val amountOfRetries =
        actualResult.analysisResponse.amountOfRetries ?: 0

    val metrics = EvaluationMetrics(
        truePositives = classification.truePositiveIds.size,
        falsePositives = classification.falsePositiveIds.size,
        falseNegatives = classification.falseNegativeIds.size,
        trueNegatives = trueNegativesCount,
        isSuccessful =
            actualComparisonValues.toSet() ==
                expectedComparisonValues.toSet(),
        amountOfRetries = amountOfRetries,
        ragMetrics = ragMetrics,
        perElementType = perElementType, 
        perClassMetrics = perClassMetrics
    )

    val expectedDisplayIds =
        if (isMultiLabelEvaluation) {
            expectedValues
                .filter { scopeIds == null || it.value in scopeIds }
                .filter { it.classification.isNotEmpty() }
                .map { it.value }
                .distinct()
        } else {
            expectedActivityIds
        }

    val testCaseReport = TestCaseReport(
        testCaseId = entry.id,
        testCaseName = entry.name,
        datasetId = entry.datasetId,
        imageSrc = buildPreviewUrl(
            testCaseId = entry.id,
            correctActivityIds = classificationIds.truePositiveIds,
            falsePositiveIds = classificationIds.falsePositiveIds,
            falseNegativeIds = classificationIds.falseNegativeIds
        ),
        correctActivityIds = classificationIds.truePositiveIds,
        falsePositiveIds = classificationIds.falsePositiveIds,
        falseNegativeIds = classificationIds.falseNegativeIds,
        expectedNamesWithIds = getNamesWithIds(
            bpmnModel,
            expectedDisplayIds,
            labelOverrides
        ),
        actualNamesWithIds = getNamesWithIds(
            bpmnModel,
            actualActivityIds,
            labelOverrides
        ),
        isSuccessful = metrics.isSuccessful,
        result = actualValues,
        amountOfRetries = amountOfRetries,
        ragMetrics = ragMetrics,
        ragPromptContext = actualResult.analysisResponse.ragPromptContext,
        perElementType = perElementType,
        warnings = warnings,
        metrics = metrics
    )

    return EvaluationOutcome.Success(
        testCaseReport,
        metrics
    )
}
}