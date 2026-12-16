package de.mertendieckmann.griplbackend.adapter.web

import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsLatex
import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsReport
import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsService
import de.mertendieckmann.griplbackend.security.authenticatedUserId
import de.mertendieckmann.griplbackend.security.requirePrivilegedGriplRole
import io.swagger.v3.oas.annotations.Operation
import org.springframework.http.ContentDisposition
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ServerWebExchange
import reactor.core.publisher.Mono
import reactor.core.scheduler.Schedulers

data class DatasetStatisticsRequest(
    val datasetIds: List<Int>? = null
)

@RestController
@RequestMapping("/dataset/statistics")
class DatasetStatisticsController(
    private val statisticsService: DatasetStatisticsService
) {
    @Operation(
        summary = "Calculate dataset statistics",
        description = "Returns one column per selected dataset and a total for multiple datasets. " +
            "Omit datasetIds to include all datasets owned by the caller. " +
            "An empty list returns an empty report."
    )
    @PostMapping(
        consumes = [MediaType.APPLICATION_JSON_VALUE],
        produces = [MediaType.APPLICATION_JSON_VALUE]
    )
    fun calculate(
        @RequestBody request: DatasetStatisticsRequest,
        exchange: ServerWebExchange
    ): Mono<DatasetStatisticsReport> = reportForCaller(request, exchange)

    @Operation(
        summary = "Download dataset statistics as a LaTeX table",
        description = "Uses the same dataset selection as the statistics report. " +
            "Set perClass to true to show the predefined GDPR classes."
    )
    @PostMapping(
        "/latex",
        consumes = [MediaType.APPLICATION_JSON_VALUE],
        produces = [MediaType.TEXT_PLAIN_VALUE]
    )
    fun downloadLatex(
        @RequestBody request: DatasetStatisticsRequest,
        @RequestParam(name = "perClass", defaultValue = "false") perClass: Boolean,
        exchange: ServerWebExchange
    ): Mono<ResponseEntity<String>> =
        reportForCaller(request, exchange).map { report ->
            ResponseEntity.ok()
                .contentType(MediaType("text", "plain", Charsets.UTF_8))
                .headers { headers ->
                    headers.contentDisposition = ContentDisposition.attachment()
                        .filename("dataset-statistics.tex")
                        .build()
                }
                .body(DatasetStatisticsLatex.render(report, perClass))
        }

    private fun reportForCaller(
        request: DatasetStatisticsRequest,
        exchange: ServerWebExchange
    ): Mono<DatasetStatisticsReport> {
        val ownerUserId = exchange.authenticatedUserId()
        exchange.requirePrivilegedGriplRole()

        return Mono.fromCallable {
            statisticsService.calculate(ownerUserId, request.datasetIds)
        }.subscribeOn(Schedulers.boundedElastic())
    }
}
