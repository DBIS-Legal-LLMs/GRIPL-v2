package de.mertendieckmann.griplbackend.adapter.web

import de.mertendieckmann.griplbackend.adapter.auth.AuthServiceClient
import de.mertendieckmann.griplbackend.adapter.web.utils.ControllerUtils
import de.mertendieckmann.griplbackend.config.LlmConfig
import de.mertendieckmann.griplbackend.evaluation.MultiEvaluationRunner
import de.mertendieckmann.griplbackend.model.dto.EvaluationMetadataReport
import de.mertendieckmann.griplbackend.repository.CustomAnalysisEndpointRepository
import de.mertendieckmann.griplbackend.model.dto.EvaluationReportStepInfo
import de.mertendieckmann.griplbackend.model.dto.ModelReportEnvelope
import de.mertendieckmann.griplbackend.model.dto.MultiEvaluationRequest
import de.mertendieckmann.griplbackend.model.dto.PromptInfo
import de.mertendieckmann.griplbackend.security.authenticatedUserId
import de.mertendieckmann.griplbackend.security.bearerToken
import de.mertendieckmann.griplbackend.security.requirePrivilegedGriplRole
import io.swagger.v3.oas.annotations.Operation
import kotlinx.coroutines.flow.Flow
import org.springframework.core.env.Environment
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import org.springframework.web.server.ServerWebExchange

// GRIPL-v2#40: running evaluations is part of the "Evaluation" surface,
// admin/researcher only — dpo and end-user only get the sandbox. On top of
// that role gate, every dataset/test-case id in the request is scoped to the
// caller (the authenticated user id is threaded through to
// MultiEvaluationRunner) — being admin/researcher does not let you evaluate
// or read back another user's private data.
@RestController
@RequestMapping("/gdpr/evaluation")
class EvaluationController(
    private val multiEvaluationRunner: MultiEvaluationRunner,
    private val env: Environment,
    private val authServiceClient: AuthServiceClient,
    private val customAnalysisEndpointRepository: CustomAnalysisEndpointRepository
) {

    private suspend fun requireOpenRouterApiKey(exchange: ServerWebExchange): String =
        authServiceClient.getOpenRouterApiKey(exchange.bearerToken())
            ?: throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Set your OpenRouter API key in account settings before running an evaluation"
            )

    /** Every endpoint this request will run must be built-in or the caller's own custom one. */
    private fun requireOwnedEndpoints(request: MultiEvaluationRequest, userId: String) {
        val endpoints = listOf(request.defaultEvaluationEndpoint) + request.models.map { it.evaluationEndpoint }
        endpoints.forEach { ControllerUtils.requireOwnedCustomEndpoint(it, customAnalysisEndpointRepository, userId) }
    }

    private fun MultiEvaluationRequest.withApiKey(apiKey: String): MultiEvaluationRequest =
        copy(models = models.map { it.copy(llmProps = (it.llmProps ?: LlmConfig.Companion.LlmPropsOverride()).copy(apiKey = apiKey)) })

    @Operation(summary = "Evaluates the classification algorithm against the dataset (markdown)")
    @PostMapping("/markdown", produces = [MediaType.TEXT_MARKDOWN_VALUE])
    suspend fun evaluate(@RequestBody request: MultiEvaluationRequest, exchange: ServerWebExchange): String {
        val userId = exchange.authenticatedUserId()
        exchange.requirePrivilegedGriplRole()
        val apiKey = requireOpenRouterApiKey(exchange)
        val sb = StringBuilder()
        var currentGroup: ReportGroup? = null
        val resolvedRequest = ControllerUtils.resolveEnvironmentVariables(request, env)
            ?.withApiKey(apiKey)
            ?: throw IllegalArgumentException("Invalid request after resolving environment variables.")
        requireOwnedEndpoints(resolvedRequest, userId)

        multiEvaluationRunner.runAll(resolvedRequest, userId).collect { envelope ->
            val report = envelope.report
            
            if (report is EvaluationMetadataReport) {
                sb.appendLine(report.toMarkdown()).appendLine()
                return@collect
            }
            
            if (report is EvaluationReportStepInfo) {
                return@collect
            }
            
            val group = ReportGroup(
                runNumber = envelope.runNumber,
                modelLabel = envelope.modelLabel,
                promptInfo = envelope.promptInfo
            )
            
            if (currentGroup != group) {
                if (currentGroup != null) sb.appendLine()
                
                sb.appendLine("# Modell: ${group.modelLabel}")
                group.promptInfo?.let { sb.appendLine("## Prompt: ${it.displayName()}") }
                
                if (group.runNumber > 1) { sb.appendLine("_Durchlauf: ${group.runNumber}_") }
                
                sb.appendLine()
                currentGroup = group
            }
            
            report.toMarkdown()
                .takeIf { it.isNotBlank() }
                ?.let { 
                    sb.appendLine(it).appendLine()
                }
        }

        return sb.toString().trimEnd()
    }

    @Operation(summary = "Evaluates the classification algorithm against the dataset (NDJSON stream)")
    @PostMapping("/stream", produces = [MediaType.APPLICATION_NDJSON_VALUE])
    suspend fun evaluateStream(@RequestBody request: MultiEvaluationRequest, exchange: ServerWebExchange): Flow<ModelReportEnvelope> {
        val userId = exchange.authenticatedUserId()
        exchange.requirePrivilegedGriplRole()
        val apiKey = requireOpenRouterApiKey(exchange)
        val resolvedRequest = ControllerUtils.resolveEnvironmentVariables(request, env)
            ?.withApiKey(apiKey)
            ?: throw IllegalArgumentException("Invalid request after resolving environment variables.")
        requireOwnedEndpoints(resolvedRequest, userId)
        return multiEvaluationRunner.runAll(resolvedRequest, userId)
    }
    
    data class ReportGroup(
        val runNumber: Int,
        val modelLabel: String,
        val promptInfo: PromptInfo?
    )
}
