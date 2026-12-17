package de.mertendieckmann.griplbackend.adapter.web

import de.mertendieckmann.griplbackend.application.dataset.DatasetStatistics
import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsColumn
import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsLatex
import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsReport
import de.mertendieckmann.griplbackend.application.dataset.DatasetStatisticsService
import de.mertendieckmann.griplbackend.security.AUTHENTICATED_GRIPL_ROLE_ATTRIBUTE
import de.mertendieckmann.griplbackend.security.AUTHENTICATED_USER_ID_ATTRIBUTE
import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.verify
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.springframework.http.MediaType
import org.springframework.test.web.reactive.server.WebTestClient
import org.springframework.web.server.WebFilter

class DatasetStatisticsControllerTest {

    private val service = mock<DatasetStatisticsService>()
    private val owner = "researcher-1"

    private fun client(role: String): WebTestClient =
        WebTestClient.bindToController(DatasetStatisticsController(service))
            .webFilter<WebTestClient.ControllerSpec>(WebFilter { exchange, chain ->
                exchange.attributes[AUTHENTICATED_USER_ID_ATTRIBUTE] = owner
                exchange.attributes[AUTHENTICATED_GRIPL_ROLE_ATTRIBUTE] = role
                chain.filter(exchange)
            })
            .build()

    @Test
    fun `passes omitted empty and selected dataset IDs to the service`() {
        val client = client("researcher")
        val report = DatasetStatisticsReport(emptyList(), null)
        val selections = listOf(
            "{}" to null,
            """{"datasetIds":[]}""" to emptyList<Int>(),
            """{"datasetIds":[3,7]}""" to listOf(3, 7)
        )

        for ((json, expectedIds) in selections) {
            whenever(service.calculate(owner, expectedIds)).thenReturn(report)

            client.post().uri("/dataset/statistics")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(json)
                .exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.datasets").isArray()

            verify(service).calculate(owner, expectedIds)
        }
    }

    @Test
    fun `downloads the selected dataset in the overview and per-class formats`() {
        val selected = listOf(7)
        val report = DatasetStatisticsReport(
            listOf(DatasetStatisticsColumn(7, "Ärzte & Pflege", DatasetStatistics.from(emptyList()))),
            null
        )
        whenever(service.calculate(owner, selected)).thenReturn(report)
        val client = client("researcher")

        for ((query, perClass) in listOf("" to false, "?perClass=true" to true)) {
            val result = client.post().uri("/dataset/statistics/latex$query")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue("""{"datasetIds":[7]}""")
                .exchange()
                .expectStatus().isOk()
                .expectBody().returnResult()

            val headers = result.responseHeaders
            assertEquals("attachment", headers.contentDisposition.type)
            assertEquals("dataset-statistics.tex", headers.contentDisposition.filename)
            assertEquals(MediaType("text", "plain", Charsets.UTF_8), headers.contentType)
            assertArrayEquals(
                DatasetStatisticsLatex.render(report, perClass).toByteArray(Charsets.UTF_8),
                result.responseBody
            )
        }
    }

    @Test
    fun `a DPO cannot download dataset statistics`() {
        client("dpo").post().uri("/dataset/statistics/latex")
            .contentType(MediaType.APPLICATION_JSON)
            .bodyValue("{}")
            .exchange()
            .expectStatus().isForbidden()

        verifyNoInteractions(service)
    }

    @Test
    fun `a DPO cannot request dataset statistics`() {
        client("dpo").post().uri("/dataset/statistics")
            .contentType(MediaType.APPLICATION_JSON)
            .bodyValue("{}")
            .exchange()
            .expectStatus().isForbidden()

        verifyNoInteractions(service)
    }
}
