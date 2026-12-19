package de.mertendieckmann.griplbackend.adapter.web

import de.mertendieckmann.griplbackend.adapter.web.utils.ControllerUtils
import de.mertendieckmann.griplbackend.application.DefaultPromptVersionNotConfiguredException
import de.mertendieckmann.griplbackend.application.PromptManagementService
import de.mertendieckmann.griplbackend.application.PromptTemplateRenderer
import de.mertendieckmann.griplbackend.ai.MulticlassBpmnAnalysisAiServiceFactory
import de.mertendieckmann.griplbackend.ai.PromptBpmnAnalysisAiServiceFactory
import de.mertendieckmann.griplbackend.application.analyzer.AnalysisService
import de.mertendieckmann.griplbackend.config.LlmConfig
import de.mertendieckmann.griplbackend.model.dto.AnalysisEndpoint
import de.mertendieckmann.griplbackend.model.dto.AnalysisPrompt
import de.mertendieckmann.griplbackend.model.dto.AnalysisResponse
import de.mertendieckmann.griplbackend.model.dto.CustomAnalysisResponseType
import de.mertendieckmann.griplbackend.model.dto.DefaultAnalysisPrompt
import de.mertendieckmann.griplbackend.model.dto.PromptVersionOverride
import de.mertendieckmann.griplbackend.model.dto.RagMode
import de.mertendieckmann.griplbackend.model.dto.MulticlassAnalysisResponse
import de.mertendieckmann.griplbackend.repository.CustomAnalysisEndpointRepository
import de.mertendieckmann.griplbackend.security.authenticatedUserId
import io.swagger.v3.oas.annotations.Operation
import org.springframework.beans.factory.annotation.Qualifier
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.http.codec.multipart.FilePart
import org.springframework.http.codec.multipart.FormFieldPart
import org.springframework.web.bind.annotation.*
import org.springframework.web.server.ResponseStatusException
import org.springframework.web.server.ServerWebExchange
import reactor.core.publisher.Mono
import reactor.core.scheduler.Schedulers

@RestController
@RequestMapping("/gdpr/analysis")
class AnalysisController(
    private val analysisService: AnalysisService,
    private val promptManagementService: PromptManagementService,
    private val customAnalysisEndpointRepository: CustomAnalysisEndpointRepository,
    @Qualifier("analysisEndpoints") private val analysisEndpoints: List<AnalysisEndpoint>
) {

    @Operation(
        summary = "Get all available analysis endpoints",
        description = "Returns the built-in analysis endpoints plus the custom endpoints uploaded by the authenticated user."
    )
    @GetMapping("/endpoints", produces = [MediaType.APPLICATION_JSON_VALUE])
    fun getAnalysisEndpoints(exchange: ServerWebExchange): Mono<ResponseEntity<List<AnalysisEndpoint>>> {
        val userId = exchange.authenticatedUserId()
        return Mono.fromCallable {
            val defaultPromptMetadata = promptManagementService.getDefaultPromptVersion(userId)
                ?.let { promptManagementService.getPromptMetadata(it) }
            val builtInEndpoints = analysisEndpoints.map { endpoint ->
                if (endpoint.endpoint == "/gdpr/analysis/prompt-engineering") {
                    endpoint.copy(name = "Binary Default Prompt", promptMetadata = defaultPromptMetadata)
                } else {
                    endpoint
                }
            }
            val customEndpoints = customAnalysisEndpointRepository.listByOwner(userId).map {
                AnalysisEndpoint(
                    name = it.name,
                    endpoint = "/gdpr/analysis/custom/${it.id}",
                    responseType = it.responseType
                )
            }
            builtInEndpoints + customEndpoints
        }.subscribeOn(Schedulers.boundedElastic()).map { ResponseEntity(it, HttpStatus.OK) }
    }

    @Operation(
        summary = "Get the built-in analyzers' default prompts",
        description = "Returns the prompt text each built-in endpoint uses, read-only — lets users inspect what a" +
            " built-in endpoint actually does without being able to edit it."
    )
    @GetMapping("/default-prompts", produces = [MediaType.APPLICATION_JSON_VALUE])
    fun getDefaultPrompts(exchange: ServerWebExchange): List<DefaultAnalysisPrompt> {
        return listOf(
            DefaultAnalysisPrompt(
                name = "Binary Default Prompt",
                responseType = CustomAnalysisResponseType.BINARY,
                promptText = promptManagementService.getDefaultPromptVersion(exchange.authenticatedUserId())?.template ?: ""
            ),
            DefaultAnalysisPrompt(
                name = "Multiclass Analysis",
                responseType = CustomAnalysisResponseType.MULTICLASS,
                promptText = MulticlassBpmnAnalysisAiServiceFactory.defaultPrompt
            )
        )
    }

    @Operation(
        summary = "Analyzes BPMN-XML for GDPR relevance with prompt engineering",
        description = "Upload a BPMN XML document (file part **bpmnFile**). The service analyzes it with an LLM, and returns a list"
            + " of GDPR-relevant elements found in the BPMN model, including the reasoning for each element."
    )
    @PostMapping(
        "/prompt-engineering",
        consumes = [MediaType.MULTIPART_FORM_DATA_VALUE],
        produces = [MediaType.APPLICATION_JSON_VALUE]
    )
    fun analyzeBpmnForGdprPromptEngineering(
        @RequestPart("bpmnFile") file: FilePart,
        @RequestPart("promptVersionId", required = false) promptVersionIdPart: FormFieldPart?,
        @RequestPart("promptVersionOverride", required = false) promptVersionOverride: PromptVersionOverride?,
        @RequestPart("llmProps", required = false) llmPropsOverrides: LlmConfig.Companion.LlmPropsOverride? = null,
        @RequestPart("useRag", required = false) useRagPart: org.springframework.http.codec.multipart.FormFieldPart?,
        @RequestPart("ragMode", required = false) ragModePart: org.springframework.http.codec.multipart.FormFieldPart?,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<AnalysisResponse>> {
        val useRag = useRagPart?.value()?.toBooleanStrictOrNull() ?: false
        val ragMode = parseRagMode(ragModePart)
        val analysisPrompt = getAnalysisPrompt(
            promptVersionIdPart,
            promptVersionOverride,
            exchange.authenticatedUserId()
        )
        
        val bpmnXmlMono: Mono<String> = ControllerUtils.getBpmnXmlMono(file)

        return bpmnXmlMono.flatMap { bpmnXml ->
            Mono.fromCallable {
                analysisService.analyzePromptEngineering(
                    bpmnXml = bpmnXml,
                    llmPropsOverride = llmPropsOverrides,
                    useRag = useRag,
                    ragMode = ragMode,
                    systemPrompt = analysisPrompt
                )
            }.subscribeOn(Schedulers.boundedElastic())
        }.map { ResponseEntity.ok(it) }
    }

    @Operation(
        summary = "Analyzes BPMN-XML for GDPR processing classes",
        description = "Upload a BPMN XML document (file part **bpmnFile**). The service analyzes it with an LLM and returns GDPR-relevant activity elements classified into processing classes."
    )
    @PostMapping(
        "/multiclass",
        consumes = [MediaType.MULTIPART_FORM_DATA_VALUE],
        produces = [MediaType.APPLICATION_JSON_VALUE]
    )
    fun analyzeBpmnForGdprMulticlass(
        @RequestPart("bpmnFile") file: FilePart,
        @RequestPart("llmProps", required = false) llmPropsOverrides: LlmConfig.Companion.LlmPropsOverride? = null,
        @RequestPart("useRag", required = false) useRagPart: FormFieldPart?,
        @RequestPart("ragMode", required = false) ragModePart: FormFieldPart?,
        @RequestPart("activitiesOnly", required = false) activitiesOnlyPart: FormFieldPart?
    ): Mono<ResponseEntity<MulticlassAnalysisResponse>> {

        val useRag = useRagPart?.value()?.toBooleanStrictOrNull() ?: false
        val ragMode = parseRagMode(ragModePart)
        val activitiesOnly = activitiesOnlyPart?.value()?.toBooleanStrictOrNull() ?: false

        val bpmnXmlMono: Mono<String> = ControllerUtils.getBpmnXmlMono(file)

        return bpmnXmlMono.flatMap { bpmnXml ->
            Mono.fromCallable {
                analysisService.analyzeMulticlass(
                    bpmnXml = bpmnXml,
                    llmPropsOverride = llmPropsOverrides,
                    useRag = useRag,
                    ragMode = ragMode,
                    activitiesOnly = activitiesOnly
                )
            }.subscribeOn(Schedulers.boundedElastic())
        }.map { ResponseEntity.ok(it) }
    }

    @Operation(
        summary = "Analyzes BPMN-XML with a user-uploaded custom endpoint",
        description = "Upload a BPMN XML document (file part **bpmnFile**). Runs it against the stored prompt of the custom" +
            " analysis endpoint identified by [id], returning either a binary or multiclass result depending on how" +
            " that endpoint was configured."
    )
    @PostMapping(
        "/custom/{id}",
        consumes = [MediaType.MULTIPART_FORM_DATA_VALUE],
        produces = [MediaType.APPLICATION_JSON_VALUE]
    )
    fun analyzeBpmnForGdprCustom(
        @PathVariable id: Long,
        @RequestPart("bpmnFile") file: FilePart,
        @RequestPart("llmProps", required = false) llmPropsOverrides: LlmConfig.Companion.LlmPropsOverride? = null,
        @RequestPart("activitiesOnly", required = false) activitiesOnlyPart: FormFieldPart?,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<Any>> {

        val userId = exchange.authenticatedUserId()
        val activitiesOnly = activitiesOnlyPart?.value()?.toBooleanStrictOrNull() ?: false

        val bpmnXmlMono: Mono<String> = ControllerUtils.getBpmnXmlMono(file)

        return bpmnXmlMono.flatMap { bpmnXml ->
            Mono.fromCallable {
                val endpoint = customAnalysisEndpointRepository.getByIdAndOwner(id, userId)
                    ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "No custom analysis endpoint found for id $id")

                // RAG usage is a fixed property of the endpoint itself (like responseType),
                // not something re-picked per analysis run.
                when (endpoint.responseType) {
                    CustomAnalysisResponseType.BINARY -> analysisService.analyzeCustomBinary(
                        bpmnXml = bpmnXml,
                        promptText = endpoint.promptText,
                        llmPropsOverride = llmPropsOverrides,
                        useRag = endpoint.ragEnabled,
                        ragMode = endpoint.ragMode ?: RagMode.HYBRID,
                        activitiesOnly = activitiesOnly
                    )
                    CustomAnalysisResponseType.MULTICLASS -> analysisService.analyzeCustomMulticlass(
                        bpmnXml = bpmnXml,
                        promptText = endpoint.promptText,
                        llmPropsOverride = llmPropsOverrides,
                        useRag = endpoint.ragEnabled,
                        ragMode = endpoint.ragMode ?: RagMode.HYBRID,
                        activitiesOnly = activitiesOnly
                    )
                }
            }.subscribeOn(Schedulers.boundedElastic())
        }.map { ResponseEntity.ok(it) }
    }


    private fun parseRagMode(ragModePart: FormFieldPart?): RagMode {
        val raw = ragModePart?.value() ?: return RagMode.HYBRID
        return try {
            RagMode.fromString(raw)
        } catch (e: IllegalArgumentException) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, e.message)
        }
    }

    /**
     * Resolves the effective prompt for one analysis request.
     *
     * An override takes precedence over a persisted prompt version. If no override
     * or version ID is provided, the configured default version is used. Baseline
     * behavior can only be selected through a persisted baseline prompt version and
     * cannot be overridden.
     */
    private fun getAnalysisPrompt(
        promptVersionIdPart: FormFieldPart?,
        promptVersionOverride: PromptVersionOverride?,
        ownerUserId: String
    ): AnalysisPrompt {
        val promptVersionId = promptVersionIdPart
            ?.value()
            ?.takeIf { it.isNotBlank() }
            ?.toLongOrNull()
            ?: if (promptVersionIdPart != null) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "promptVersionId must be a valid number")
            } else {
                null
            }

        val storedPromptVersion = promptVersionId?.let {
            promptManagementService.getPromptVersionById(it, ownerUserId)
        }

        val isBaseline = storedPromptVersion?.promptId == 0L

        if (isBaseline && promptVersionOverride != null) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The baseline prompt cannot be overridden.")
        }

        if (promptVersionOverride != null) {
            if (promptVersionOverride.template.isBlank()) {
                throw ResponseStatusException(HttpStatus.BAD_REQUEST, "The prompt template must not be blank.")
            }
            PromptTemplateRenderer.validate(promptVersionOverride.template)

            return promptVersionOverride.toAnalysisPrompt()
        }

        if (storedPromptVersion != null) {
            return storedPromptVersion.toAnalysisPrompt()
        }

        val defaultPromptVersion = promptManagementService.getDefaultPromptVersion(ownerUserId)
            ?: throw DefaultPromptVersionNotConfiguredException()

        return defaultPromptVersion.toAnalysisPrompt()
    }
}
