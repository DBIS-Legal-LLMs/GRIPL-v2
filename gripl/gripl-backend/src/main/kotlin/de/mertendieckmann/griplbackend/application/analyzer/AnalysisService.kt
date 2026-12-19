package de.mertendieckmann.griplbackend.application.analyzer

import de.mertendieckmann.griplbackend.adapter.web.utils.ControllerUtils
import de.mertendieckmann.griplbackend.application.DefaultPromptVersionNotConfiguredException
import de.mertendieckmann.griplbackend.application.PromptManagementService
import de.mertendieckmann.griplbackend.config.LlmConfig
import de.mertendieckmann.griplbackend.model.dto.AnalysisResponse
import de.mertendieckmann.griplbackend.model.dto.MulticlassAnalysisResponse
import de.mertendieckmann.griplbackend.model.dto.RagMode
import de.mertendieckmann.griplbackend.model.dto.AnalysisPrompt
import org.springframework.core.env.Environment
import org.springframework.stereotype.Service

/**
 * Shared "build LLM -> pick analyzer -> analyze" wiring used by both the
 * synchronous /gdpr/analysis endpoints (AnalysisController) and the sequential
 * process-model job runner (ProcessModelJobRunner), so the two don't drift.
 */
@Service
class AnalysisService(
    private val analyzerFactory: AnalyzerFactory,
    private val llmConfig: LlmConfig,
    private val env: Environment,
    private val promptManagementService: PromptManagementService
) {

    fun analyzePromptEngineering(
        bpmnXml: String,
        llmPropsOverride: LlmConfig.Companion.LlmPropsOverride?,
        useRag: Boolean,
        ragMode: RagMode,
        systemPrompt: AnalysisPrompt? = null,
        activitiesOnly: Boolean? = null
    ): AnalysisResponse {
        val resolvedOverride = ControllerUtils.resolveEnvironmentVariables(llmPropsOverride, env)
        val llm = llmConfig.buildStrictJsonModelWithOverride(resolvedOverride)
        val effectivePrompt = systemPrompt
            ?: promptManagementService.getDefaultPromptVersion()?.toAnalysisPrompt()
            ?: throw DefaultPromptVersionNotConfiguredException()
        val analyzer = analyzerFactory.createPromptEngineeringAnalyzer(llm, effectivePrompt)
        return analyzer.analyzeBpmnForGdpr(
            bpmnXml = bpmnXml,
            useRag = useRag,
            ragMode = ragMode,
            activitiesOnlyOverride = activitiesOnly
        )
    }

    /** Compatibility overload for callers that do not provide a prompt configuration. */
    fun analyzePromptEngineering(
        bpmnXml: String,
        llmPropsOverride: LlmConfig.Companion.LlmPropsOverride?,
        useRag: Boolean,
        ragMode: RagMode,
        activitiesOnly: Boolean
    ): AnalysisResponse = analyzePromptEngineering(
        bpmnXml = bpmnXml,
        llmPropsOverride = llmPropsOverride,
        useRag = useRag,
        ragMode = ragMode,
        systemPrompt = null,
        activitiesOnly = activitiesOnly
    )

    fun analyzeMulticlass(
        bpmnXml: String,
        llmPropsOverride: LlmConfig.Companion.LlmPropsOverride?,
        useRag: Boolean,
        ragMode: RagMode,
        activitiesOnly: Boolean
    ): MulticlassAnalysisResponse {
        val resolvedOverride = ControllerUtils.resolveEnvironmentVariables(llmPropsOverride, env)
        val llm = llmConfig.buildStrictJsonModelWithOverride(resolvedOverride)
        val analyzer = analyzerFactory.createMulticlassAnalyzer(llm)
        return analyzer.analyzeBpmnForGdpr(bpmnXml, useRag, ragMode, activitiesOnly)
    }

    fun analyzeCustomBinary(
        bpmnXml: String,
        promptText: String,
        llmPropsOverride: LlmConfig.Companion.LlmPropsOverride?,
        useRag: Boolean,
        ragMode: RagMode,
        activitiesOnly: Boolean
    ): AnalysisResponse {
        val resolvedOverride = ControllerUtils.resolveEnvironmentVariables(llmPropsOverride, env)
        val llm = llmConfig.buildStrictJsonModelWithOverride(resolvedOverride)
        val analyzer = analyzerFactory.createCustomBinaryAnalyzer(llm, AnalysisPrompt(template = promptText, variables = emptyList(), classificationScope = null, isBaseline = false))
        return analyzer.analyzeBpmnForGdpr(bpmnXml, useRag, ragMode, activitiesOnly)
    }

    fun analyzeCustomMulticlass(
        bpmnXml: String,
        promptText: String,
        llmPropsOverride: LlmConfig.Companion.LlmPropsOverride?,
        useRag: Boolean,
        ragMode: RagMode,
        activitiesOnly: Boolean
    ): MulticlassAnalysisResponse {
        val resolvedOverride = ControllerUtils.resolveEnvironmentVariables(llmPropsOverride, env)
        val llm = llmConfig.buildStrictJsonModelWithOverride(resolvedOverride)
        val analyzer = analyzerFactory.createCustomMulticlassAnalyzer(llm, promptText)
        return analyzer.analyzeBpmnForGdpr(bpmnXml, useRag, ragMode, activitiesOnly)
    }
}
