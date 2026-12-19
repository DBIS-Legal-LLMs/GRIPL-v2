package de.mertendieckmann.griplbackend.adapter.web

import de.mertendieckmann.griplbackend.adapter.auth.AuthServiceClient
import de.mertendieckmann.griplbackend.adapter.web.utils.ControllerUtils
import de.mertendieckmann.griplbackend.application.ProcessModelJobRunner
import de.mertendieckmann.griplbackend.application.PromptManagementService
import de.mertendieckmann.griplbackend.config.LlmConfig
import de.mertendieckmann.griplbackend.model.dto.EnqueueAnalysisRequest
import de.mertendieckmann.griplbackend.model.dto.EnqueueAnalysisResponse
import de.mertendieckmann.griplbackend.model.dto.ProcessModelAnalysisOptions
import de.mertendieckmann.griplbackend.model.dto.ProcessModel
import de.mertendieckmann.griplbackend.model.dto.ProcessModelDetailDto
import de.mertendieckmann.griplbackend.model.dto.ProcessModelListItemDto
import de.mertendieckmann.griplbackend.model.dto.ProcessModelStatus
import de.mertendieckmann.griplbackend.model.dto.PromptMetadata
import de.mertendieckmann.griplbackend.model.dto.UpdateProcessModelNameRequest
import de.mertendieckmann.griplbackend.repository.CustomAnalysisEndpointRepository
import de.mertendieckmann.griplbackend.repository.ProcessModelRepository
import de.mertendieckmann.griplbackend.security.authenticatedUserId
import de.mertendieckmann.griplbackend.security.bearerToken
import io.swagger.v3.oas.annotations.Operation
import kotlinx.coroutines.reactor.mono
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
import tools.jackson.databind.ObjectMapper
import tools.jackson.module.kotlin.readValue

@RestController
@RequestMapping("/process-models")
class ProcessModelController(
    private val repository: ProcessModelRepository,
    private val jobRunner: ProcessModelJobRunner,
    private val promptManagementService: PromptManagementService,
    private val objectMapper: ObjectMapper,
    private val authServiceClient: AuthServiceClient,
    private val customAnalysisEndpointRepository: CustomAnalysisEndpointRepository
) {

    @Operation(
        summary = "Upload a process model",
        description = "Upload a BPMN XML document (file part **bpmnFile**) to be added to the persisted process model list. " +
            "Files that are not valid BPMN are rejected with 400."
    )
    @PostMapping("", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE], produces = [MediaType.APPLICATION_JSON_VALUE])
    fun uploadProcessModel(
        @RequestPart("bpmnFile") file: FilePart,
        @RequestPart("name", required = false) namePart: FormFieldPart?,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<ProcessModelListItemDto>> {
        val userId = exchange.authenticatedUserId()
        val name = validName(namePart?.value()?.takeIf { it.isNotBlank() } ?: file.filename())

        return ControllerUtils.getBpmnXmlMono(file).flatMap { bpmnXml ->
            Mono.fromCallable {
                ControllerUtils.requireValidBpmn(bpmnXml)
                val id = repository.create(name, bpmnXml, userId)
                repository.getByIdAndOwner(id, userId)!!.toListItemDto()
            }.subscribeOn(Schedulers.boundedElastic())
        }.map { ResponseEntity.status(HttpStatus.CREATED).body(it) }
    }

    @Operation(
        summary = "List all process models",
        description = "Returns every uploaded process model (without its BPMN XML or full result, for cheap polling)."
    )
    @GetMapping("", produces = [MediaType.APPLICATION_JSON_VALUE])
    fun listProcessModels(exchange: ServerWebExchange): Mono<List<ProcessModelListItemDto>> {
        val userId = exchange.authenticatedUserId()
        return Mono.fromCallable { repository.listByOwner(userId) }.subscribeOn(Schedulers.boundedElastic())
    }

    @Operation(
        summary = "Get a process model",
        description = "Returns the full process model, including its BPMN XML and analysis result if available."
    )
    @GetMapping("/{id}", produces = [MediaType.APPLICATION_JSON_VALUE])
    fun getProcessModel(@PathVariable id: Long, exchange: ServerWebExchange): Mono<ResponseEntity<ProcessModelDetailDto>> {
        val userId = exchange.authenticatedUserId()
        // fromCallable returning null completes *empty*, not with a null value —
        // so "not found" has to be the defaultIfEmpty fallback, not a null check.
        return Mono.fromCallable { repository.getByIdAndOwner(id, userId) }
            .subscribeOn(Schedulers.boundedElastic())
            .map { model -> ResponseEntity.ok(model.toDetailDto()) }
            .defaultIfEmpty(ResponseEntity.notFound().build())
    }

    @Operation(
        summary = "Update a process model",
        description = "Replaces the BPMN XML (file part **bpmnFile**) of a process model, unless it is currently being analyzed. " +
            "**bpmnVersion** must be the version the edit is based on (from GET); if the diagram was saved elsewhere " +
            "since, the request fails with 409 instead of overwriting it. Invalid BPMN is rejected with 400. " +
            "An existing analysis result is kept, flagged as **analysisOutdated**, until the model is analyzed again."
    )
    @PutMapping("/{id}", consumes = [MediaType.MULTIPART_FORM_DATA_VALUE], produces = [MediaType.APPLICATION_JSON_VALUE])
    fun updateProcessModel(
        @PathVariable id: Long,
        @RequestPart("bpmnFile") file: FilePart,
        @RequestPart("bpmnVersion") versionPart: FormFieldPart,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<ProcessModelDetailDto>> {
        val userId = exchange.authenticatedUserId()
        val expectedVersion = versionPart.value().trim().toIntOrNull()
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "bpmnVersion must be a number")

        return ControllerUtils.getBpmnXmlMono(file).flatMap { bpmnXml ->
            Mono.fromCallable {
                val model = repository.getByIdAndOwner(id, userId)
                    ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "No process model found for id $id")
                model.requireSavableAt(expectedVersion)
                ControllerUtils.requireValidBpmn(bpmnXml)
                if (!repository.updateBpmnXmlIfUnchanged(id, userId, bpmnXml, expectedVersion)) {
                    // Something changed between the check above and the update — report what.
                    val current = repository.getByIdAndOwner(id, userId)
                        ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "No process model found for id $id")
                    current.requireSavableAt(expectedVersion)
                    throw ResponseStatusException(HttpStatus.CONFLICT, "Process model $id could not be saved, please try again")
                }
                repository.getByIdAndOwner(id, userId)!!.toDetailDto()
            }.subscribeOn(Schedulers.boundedElastic())
        }.map { ResponseEntity.ok(it) }
    }

    private fun ProcessModel.requireSavableAt(expectedVersion: Int) {
        if (status == ProcessModelStatus.RUNNING) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Process model $id is currently being analyzed")
        }
        if (bpmnVersion != expectedVersion) {
            throw ResponseStatusException(
                HttpStatus.CONFLICT,
                "Process model '$name' was saved elsewhere (e.g. in another tab) since you opened it. " +
                    "Reload the page to get the latest version — download your diagram first to keep your changes."
            )
        }
    }

    @Operation(
        summary = "Rename a process model",
        description = "Changes the display name of a process model. Allowed at any time, also during an analysis."
    )
    @PatchMapping("/{id}/name", consumes = [MediaType.APPLICATION_JSON_VALUE], produces = [MediaType.APPLICATION_JSON_VALUE])
    fun renameProcessModel(
        @PathVariable id: Long,
        @RequestBody request: UpdateProcessModelNameRequest,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<ProcessModelListItemDto>> {
        val userId = exchange.authenticatedUserId()
        val name = validName(request.name)

        return Mono.fromCallable {
            if (!repository.updateName(id, userId, name)) {
                throw ResponseStatusException(HttpStatus.NOT_FOUND, "No process model found for id $id")
            }
            repository.getByIdAndOwner(id, userId)!!.toListItemDto()
        }.subscribeOn(Schedulers.boundedElastic()).map { ResponseEntity.ok(it) }
    }

    @Operation(
        summary = "Delete a process model",
        description = "Deletes a process model, unless it is currently being analyzed."
    )
    @DeleteMapping("/{id}")
    fun deleteProcessModel(@PathVariable id: Long, exchange: ServerWebExchange): Mono<ResponseEntity<Void>> {
        val userId = exchange.authenticatedUserId()
        return Mono.fromCallable {
            val model = repository.getByIdAndOwner(id, userId)
                ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "No process model found for id $id")
            if (model.status == ProcessModelStatus.RUNNING) {
                throw ResponseStatusException(HttpStatus.CONFLICT, "Process model $id is currently being analyzed")
            }
            repository.deleteIfNotRunning(id, userId)
        }.subscribeOn(Schedulers.boundedElastic()).map { ResponseEntity.noContent().build<Void>() }
    }

    @Operation(
        summary = "Enqueue process models for analysis",
        description = "Queues the given process model ids for sequential analysis. Ids already queued or running are skipped."
    )
    @PostMapping("/analyze", consumes = [MediaType.APPLICATION_JSON_VALUE], produces = [MediaType.APPLICATION_JSON_VALUE])
    fun analyzeProcessModels(
        @RequestBody request: EnqueueAnalysisRequest,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<EnqueueAnalysisResponse>> {
        val userId = exchange.authenticatedUserId()
        val bearerToken = exchange.bearerToken()

        // Note: a suspend block returning null makes `mono { }` complete
        // *empty* (Reactor forbids onNext(null)) rather than emitting null,
        // so a missing key has to be turned into a thrown exception here —
        // checking for null downstream in flatMap would just never run.
        return mono {
            authServiceClient.getOpenRouterApiKey(bearerToken)
                ?: throw ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Set your OpenRouter API key in account settings before running an analysis"
                )
        }
            .flatMap { apiKey ->
                val requestWithKey = request.copy(
                    llmProps = (request.llmProps ?: LlmConfig.Companion.LlmPropsOverride()).copy(apiKey = apiKey)
                )

                Mono.fromCallable {
                    // The job runner later resolves this endpoint with no user
                    // context, so it has to be the caller's own right here.
                    ControllerUtils.requireOwnedCustomEndpoint(
                        requestWithKey.endpoint, customAnalysisEndpointRepository, userId
                    )
                    // Ids that aren't the caller's own are skipped exactly like
                    // ones that don't exist — never enqueued, never revealed.
                    val owned = repository.filterOwnedIds(requestWithKey.ids, userId)
                    val defaultPrompt = if (requestWithKey.endpoint == PROMPT_ENGINEERING_ENDPOINT) {
                        promptManagementService.getDefaultPromptVersion(userId)
                    } else {
                        null
                    }
                    val enqueued = jobRunner.enqueue(
                        requestWithKey.copy(ids = owned),
                        defaultPrompt?.toAnalysisPrompt(),
                        defaultPrompt?.let { promptManagementService.getPromptMetadata(it) }
                    )
                    val skipped = requestWithKey.ids.filter { it !in enqueued }
                    EnqueueAnalysisResponse(enqueuedIds = enqueued, skippedIds = skipped)
                }.subscribeOn(Schedulers.boundedElastic())
                    .map { ResponseEntity.status(HttpStatus.ACCEPTED).body(it) }
            }
    }

    private companion object {
        const val PROMPT_ENGINEERING_ENDPOINT = "/gdpr/analysis/prompt-engineering"
        /** Matches `process_model.name varchar(255)`. */
        const val MAX_NAME_LENGTH = 255
    }

    /** Trimmed [raw] if it fits `process_model.name`; a 400 instead of a database error otherwise. */
    private fun validName(raw: String?): String {
        val name = raw?.trim()
        if (name.isNullOrEmpty()) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Name must not be empty")
        }
        if (name.length > MAX_NAME_LENGTH) {
            throw ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Name must be at most $MAX_NAME_LENGTH characters long (got ${name.length}): '${name.take(40)}…'"
            )
        }
        return name
    }

    private fun ProcessModel.toListItemDto(): ProcessModelListItemDto {
        return ProcessModelListItemDto(
            id = id,
            name = name,
            status = status,
            analysisEndpoint = analysisEndpoint,
            totalElements = totalElements,
            criticalElementCount = criticalElementCount,
            errorMessage = errorMessage,
            createdAt = createdAt,
            updatedAt = updatedAt,
            analysisOutdated = analysisOutdated,
            promptMetadata = promptMetadata()
        )
    }

    private fun ProcessModel.toDetailDto(): ProcessModelDetailDto {
        return ProcessModelDetailDto(
            id = id,
            name = name,
            bpmnXml = bpmnXml,
            status = status,
            analysisEndpoint = analysisEndpoint,
            analysisResult = analysisResultJson?.let { objectMapper.readValue<Any>(it) },
            amountOfRetries = amountOfRetries,
            totalElements = totalElements,
            criticalElementCount = criticalElementCount,
            errorMessage = errorMessage,
            createdAt = createdAt,
            updatedAt = updatedAt,
            analysisOutdated = analysisOutdated,
            bpmnVersion = bpmnVersion,
            promptMetadata = promptMetadata()
        )
    }

    private fun ProcessModel.promptMetadata(): PromptMetadata? = analysisOptionsJson
        ?.let { runCatching { objectMapper.readValue<ProcessModelAnalysisOptions>(it).promptMetadata }.getOrNull() }
}
