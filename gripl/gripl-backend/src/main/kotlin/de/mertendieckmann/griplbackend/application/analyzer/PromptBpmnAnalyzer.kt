package de.mertendieckmann.griplbackend.application.analyzer

import de.mertendieckmann.griplbackend.ai.JsonFixAiServiceFactory
import de.mertendieckmann.griplbackend.ai.BpmnAnalysisAiServiceFactory
import de.mertendieckmann.griplbackend.ai.SharedChatMemoryProvider
import de.mertendieckmann.griplbackend.application.BpmnExtractor
import de.mertendieckmann.griplbackend.application.SafetyNet
import de.mertendieckmann.griplbackend.adapter.rag.RagApiClient
import de.mertendieckmann.griplbackend.application.rag.RagContextAugmenter
import de.mertendieckmann.griplbackend.config.RagApiProperties
import de.mertendieckmann.griplbackend.model.BpmnElement
import de.mertendieckmann.griplbackend.model.dto.AnalysisResponse
import de.mertendieckmann.griplbackend.model.dto.RagMode
import de.mertendieckmann.griplbackend.model.dto.AnalysisPrompt
import de.mertendieckmann.griplbackend.model.dto.ClassificationScope
import de.mertendieckmann.griplbackend.application.PromptTemplateRenderer
import dev.langchain4j.model.chat.ChatModel
import io.github.oshai.kotlinlogging.KotlinLogging
import java.util.*

/**
 * Binary (critical/not-critical) BPMN analyzer. 
 */
class PromptBpmnAnalyzer(
    private val llm: ChatModel,
    private val ragApiClient: RagApiClient,
    private val ragApiProperties: RagApiProperties,
    private val prompt: AnalysisPrompt
) : BpmnAnalyzer {

    private val log = KotlinLogging.logger { }
    private val memoryProvider = SharedChatMemoryProvider(50)
    private val jsonFixAiService = JsonFixAiServiceFactory.create(llm, memoryProvider)
    private val safetyNet = SafetyNet { sessionId, error -> jsonFixAiService.fixAnalysisResultJson(sessionId, error) }
    private val ragAugmenter = RagContextAugmenter(ragApiClient, ragApiProperties)
    
    /**
     * Analyzes the supplied BPMN model and returns the elements classified as
     * GDPR-relevant.
     *
     * Baseline analysis uses the raw BPMN XML and ignores RAG. Regular analysis
     * uses extracted BPMN elements and optionally enriches them with RAG context.
     */
    override fun analyzeBpmnForGdpr(
        bpmnXml: String,
        useRag: Boolean,
        ragMode: RagMode,
        activitiesOnlyOverride: Boolean?
    ): AnalysisResponse {
        val sessionId = UUID.randomUUID().toString()
        val bpmnElements = BpmnExtractor().extractBpmnElements(bpmnXml)
        val effectiveActivitiesOnly = prompt.classificationScope
            ?.let { it == ClassificationScope.ACTIVITIES_ONLY }
            ?: (activitiesOnlyOverride ?: false)

        return if (prompt.isBaseline) {
            analyzeBaseline(sessionId, bpmnXml, bpmnElements)
        } else {
            analyzePromptEngineering(sessionId, bpmnElements, useRag, ragMode, effectiveActivitiesOnly)
        }
    }
    
    /**
     * Analyzes the BPMN model using the baseline processing behavior of the
     * former /gdpr/analysis/baseline endpoint.
     *
     * The baseline prompt now is supplied through the prompt library, but the
     * BPMN input remains raw XML and no RAG context is retrieved.
     */
    private fun analyzeBaseline(
        sessionId: String,
        bpmnXml: String,
        bpmnElements: Set<BpmnElement>
    ): AnalysisResponse {
        val systemPrompt = PromptTemplateRenderer.render(prompt.template, prompt.variables, useRag = false)

        val aiService = BpmnAnalysisAiServiceFactory.create(llm, memoryProvider, systemPrompt)

        val result = safetyNet.safeGuardResultParsing(
            sessionId = sessionId,
            maxRetries = 3
        ) {
            aiService.analyzeXml(sessionId, bpmnXml)
        }

        val analysisResult = result.first.resolveActivities(bpmnElements)
        val amountOfRetries = result.second

        log.info { "BPMN Analysis Result: $analysisResult" }

        return AnalysisResponse.fromBpmnAnalysisResult(analysisResult, bpmnElements, amountOfRetries)
    }
    
    /**
     * Analyzes the BPMN model using the specified prompt version from the prompt
     * library that is not the baseline version. 
     *
     * Without RAG, the extracted BPMN elements are analyzed directly. With RAG,
     * retrieved GDPR context is added to the model input.
     * 
     * This is equivalent to the behavior of the former /gdpr/analysis/prompt-engineering endpoint.
     */
    private fun analyzePromptEngineering(
        sessionId: String,
        bpmnElements: Set<BpmnElement>,
        useRag: Boolean,
        ragMode: RagMode,
        activitiesOnly: Boolean
    ): AnalysisResponse {
        val systemPrompt = PromptTemplateRenderer.render(prompt.template, prompt.variables, useRag)

        val bpmnAnalysisAiService = BpmnAnalysisAiServiceFactory.create(llm, memoryProvider, systemPrompt)

        if (useRag) {
            val ragFetch = ragAugmenter.fetchRagContext(
                bpmnElements, ragMode, maxConcurrency = ragApiProperties.maxConcurrency, activitiesOnly = activitiesOnly
            )
            val ragContextMap = ragFetch.context

            val pool = ragAugmenter.buildDedupedPool(ragContextMap)

            log.debug {
                "Deduped RAG pool: ${pool.entityLines.size} entities | " +
                    "${pool.relationshipLines.size} relationships | ${pool.documentLines.size} documents"
            }

            val result = safetyNet.safeGuardResultParsing(sessionId, maxRetries = 3) {
                val formattedPrompt = ragAugmenter.renderCombinedPrompt(bpmnElements, pool)
                bpmnAnalysisAiService.analyzeElementsWithRagContext(sessionId, formattedPrompt)
            }

            val analysisResult = result.first.resolveActivities(bpmnElements)
            val amountOfRetries = result.second
            val ragContext = ragAugmenter.parseRagContextForResponse(ragContextMap, bpmnElements)

            log.info { "BPMN Analysis Result (with RAG): $analysisResult" }

            return AnalysisResponse.fromBpmnAnalysisResult(
                analysisResult, bpmnElements, amountOfRetries, ragContext, pool.flatten(), ragFetch.warnings
            )
        } else {
            val result = safetyNet.safeGuardResultParsing(sessionId, maxRetries = 3) {
                bpmnAnalysisAiService.analyzeElements(sessionId, bpmnElements)
            }

            val analysisResult = result.first.resolveActivities(bpmnElements)
            val amountOfRetries = result.second

            log.info { "BPMN Analysis Result: $analysisResult" }

            return AnalysisResponse.fromBpmnAnalysisResult(analysisResult, bpmnElements, amountOfRetries)
        }
    }
}
