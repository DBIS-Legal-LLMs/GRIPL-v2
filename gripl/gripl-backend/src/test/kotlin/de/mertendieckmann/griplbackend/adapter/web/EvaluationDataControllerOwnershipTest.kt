package de.mertendieckmann.griplbackend.adapter.web

import de.mertendieckmann.griplbackend.application.PreviewGenerator
import de.mertendieckmann.griplbackend.model.dto.EvaluationData
import de.mertendieckmann.griplbackend.model.dto.UpdateTestcaseLanguageRequest
import de.mertendieckmann.griplbackend.model.dto.UpdateTestcaseNameRequest
import de.mertendieckmann.griplbackend.repository.DatasetRepository
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import de.mertendieckmann.griplbackend.repository.PreviewCacheRepository
import de.mertendieckmann.griplbackend.model.dto.DuplicateTestcaseRequest
import de.mertendieckmann.griplbackend.security.AUTHENTICATED_GRIPL_ROLE_ATTRIBUTE
import de.mertendieckmann.griplbackend.security.AUTHENTICATED_USER_ID_ATTRIBUTE
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.anyOrNull
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.http.HttpStatus
import org.springframework.http.codec.multipart.FilePart
import org.springframework.mock.http.server.reactive.MockServerHttpRequest
import org.springframework.mock.web.server.MockServerWebExchange
import org.springframework.web.server.ResponseStatusException
import org.springframework.core.io.buffer.DefaultDataBufferFactory
import reactor.core.publisher.Flux

/**
 * GRIPL-v2#33 — a test case is reachable only through a dataset the caller
 * owns. Repositories are mocked; these assert the controller's ownership gate
 * (404 for "not yours", 400 for a create with no parent dataset).
 *
 * GRIPL-v2#40 — every operation here also requires an admin/researcher GRIPL
 * role; `exchangeAs` defaults to `"admin"` so the #33 tests above keep testing
 * ownership rather than role gating. The role-gating tests are at the bottom.
 */
class EvaluationDataControllerOwnershipTest {

    private val evalRepo = mock<EvaluationDataRepository>()
    private val datasetRepo = mock<DatasetRepository>()
    private val previewCache = mock<PreviewCacheRepository>()
    private val previewGenerator = mock<PreviewGenerator>()
    private val controller = EvaluationDataController(evalRepo, datasetRepo, previewCache, previewGenerator)

    private fun exchangeAs(userId: String, griplRole: String? = "admin") =
        MockServerWebExchange.from(MockServerHttpRequest.get("/dataset/testcase")).apply {
            attributes[AUTHENTICATED_USER_ID_ATTRIBUTE] = userId
            if (griplRole != null) attributes[AUTHENTICATED_GRIPL_ROLE_ATTRIBUTE] = griplRole
        }

    private fun evalData(id: Long, datasetId: Long?) =
        EvaluationData(id = id, name = "tc", bpmnXml = "<x/>", expectedValues = emptyList(), datasetId = datasetId)

    private fun bpmnFile(xml: String): FilePart =
        mock<FilePart>().also { filePart ->
            whenever(filePart.content()).thenReturn(
                Flux.just(DefaultDataBufferFactory().wrap(xml.toByteArray()))
            )
        }

    @Test
    fun `get by id is 404 when the caller does not own the parent dataset`() {
        whenever(evalRepo.getEvaluationDataByIdForOwner(7, "user-1")).thenReturn(null)

        val ex = assertThrows(ResponseStatusException::class.java) {
            controller.getBpmnDataset(7, exchangeAs("user-1"))
        }
        assertEquals(HttpStatus.NOT_FOUND, ex.statusCode)
    }

    @Test
    fun `get by id returns the entry when owned`() {
        val entry = evalData(7, datasetId = 3)
        whenever(evalRepo.getEvaluationDataByIdForOwner(7, "user-1")).thenReturn(entry)

        assertEquals(entry, controller.getBpmnDataset(7, exchangeAs("user-1")))
    }

    @Test
    fun `duplicate returns 404 when the repository finds no accessible source or target`() {
        whenever(evalRepo.duplicateEvaluationData(7, 3, "user-1"))
            .thenReturn(null)

        val response = controller.duplicateBpmnDataset(
            7,
            DuplicateTestcaseRequest(targetDatasetId = 3),
            exchangeAs("user-1")
        )

        assertEquals(HttpStatus.NOT_FOUND, response.statusCode)
        verify(evalRepo).duplicateEvaluationData(7, 3, "user-1")
    }

    @Test
    fun `researcher can duplicate and receives the new test case id`() {
        whenever(evalRepo.duplicateEvaluationData(7, 3, "user-1"))
            .thenReturn(8)

        val response = controller.duplicateBpmnDataset(
            7,
            DuplicateTestcaseRequest(targetDatasetId = 3),
            exchangeAs("user-1", griplRole = "researcher")
        )

        assertEquals(HttpStatus.CREATED, response.statusCode)
        assertEquals(8, response.body)
        verify(evalRepo).duplicateEvaluationData(7, 3, "user-1")
    }

    @Test
    fun `admin can duplicate a test case`() {
        whenever(evalRepo.duplicateEvaluationData(7, 3, "user-1"))
            .thenReturn(8)

        val response = controller.duplicateBpmnDataset(
            7,
            DuplicateTestcaseRequest(targetDatasetId = 3),
            exchangeAs("user-1")
        )

        assertEquals(HttpStatus.CREATED, response.statusCode)
        assertEquals(8, response.body)
        verify(evalRepo).duplicateEvaluationData(7, 3, "user-1")
    }

    @Test
    fun `unprivileged roles cannot duplicate test cases`() {
        for (role in listOf("dpo", "end-user")) {
            val exception = assertThrows(ResponseStatusException::class.java) {
                controller.duplicateBpmnDataset(
                    7,
                    DuplicateTestcaseRequest(targetDatasetId = 3),
                    exchangeAs("user-1", griplRole = role)
                )
            }

            assertEquals(HttpStatus.FORBIDDEN, exception.statusCode)
        }

        verify(evalRepo, never()).duplicateEvaluationData(any(), any(), any(), any())
    }

    @Test
    fun `list meta is scoped to the caller`() {
        whenever(evalRepo.getEvaluationDataForOwner("user-1", 3)).thenReturn(listOf(evalData(7, 3)))

        val result = controller.getAllBpmnDatasetMeta(3, exchangeAs("user-1"))

        assertEquals(listOf(7L), result.map { it.id })
        verify(evalRepo).getEvaluationDataForOwner("user-1", 3)
    }

    @Test
    fun `insert without a datasetId is a 400`() {
        val ex = assertThrows(ResponseStatusException::class.java) {
            controller.insertBpmnDataset(
                name = "tc",
                bpmnFile = mock<FilePart>(),
                expectedValues = emptyList(),
                datasetId = null,
                exchange = exchangeAs("user-1"),
            )
        }
        assertEquals(HttpStatus.BAD_REQUEST, ex.statusCode)
        verify(evalRepo, never()).insertEvaluationData(any())
    }

    @Test
    fun `insert into a dataset the caller does not own is a 404`() {
        whenever(datasetRepo.isDatasetOwnedBy(3, "user-1")).thenReturn(false)

        val ex = assertThrows(ResponseStatusException::class.java) {
            controller.insertBpmnDataset(
                name = "tc",
                bpmnFile = mock<FilePart>(),
                expectedValues = emptyList(),
                datasetId = "3",
                exchange = exchangeAs("user-1"),
            )
        }
        assertEquals(HttpStatus.NOT_FOUND, ex.statusCode)
        verify(evalRepo, never()).insertEvaluationData(any())
    }

    @Test
    fun `invalid BPMN file is rejected before a test case is stored`() {
        whenever(datasetRepo.isDatasetOwnedBy(3, "user-1")).thenReturn(true)

        val exception = assertThrows(ResponseStatusException::class.java) {
            controller.insertBpmnDataset(
                name = "invalid model",
                bpmnFile = bpmnFile("<not-bpmn />"),
                expectedValues = emptyList(),
                datasetId = "3",
                exchange = exchangeAs("user-1"),
            ).block()
        }

        assertEquals(HttpStatus.BAD_REQUEST, exception.statusCode)
        verify(evalRepo, never()).insertEvaluationData(any())
    }

    @Test
    fun `delete of a test case the caller does not own is a 404 and does not delete`() {
        whenever(evalRepo.getEvaluationDataByIdForOwner(7, "user-1")).thenReturn(null)

        val response = controller.deleteBpmnDataset(7, exchangeAs("user-1"))

        assertEquals(HttpStatus.NOT_FOUND, response.statusCode)
        verify(evalRepo, never()).deleteEvaluationData(any(), any())
    }

    @Test
    fun `delete of an owned test case succeeds`() {
        whenever(evalRepo.getEvaluationDataByIdForOwner(7, "user-1")).thenReturn(evalData(7, 3))
        whenever(evalRepo.deleteEvaluationData(7, "user-1")).thenReturn(1)

        val response = controller.deleteBpmnDataset(7, exchangeAs("user-1"))

        assertEquals(HttpStatus.OK, response.statusCode)
        verify(evalRepo).deleteEvaluationData(7, "user-1")
    }

    // ----- role gating (GRIPL-v2#40) -----

    @Test
    fun `researcher can list test case metadata, same as admin`() {
        whenever(evalRepo.getEvaluationDataForOwner("user-1", null)).thenReturn(emptyList())

        controller.getAllBpmnDatasetMeta(null, exchangeAs("user-1", griplRole = "researcher"))

        verify(evalRepo).getEvaluationDataForOwner("user-1", null)
    }

    @Test
    fun `dpo is forbidden from listing test cases`() {
        val ex = assertThrows(ResponseStatusException::class.java) {
            controller.getAllBpmnDatasetMeta(null, exchangeAs("user-1", griplRole = "dpo"))
        }
        assertEquals(HttpStatus.FORBIDDEN, ex.statusCode)
        verify(evalRepo, never()).getEvaluationDataForOwner(any(), anyOrNull())
    }

    @Test
    fun `end-user is forbidden from deleting a test case`() {
        val ex = assertThrows(ResponseStatusException::class.java) {
            controller.deleteBpmnDataset(7, exchangeAs("user-1", griplRole = "end-user"))
        }
        assertEquals(HttpStatus.FORBIDDEN, ex.statusCode)
        verify(evalRepo, never()).deleteEvaluationData(any(), any())
    }

    // ----- rename (editable metadata, #9) -----

    @Test
    fun `renaming a test case the caller does not own is a 404 and does not update`() {
        whenever(evalRepo.getEvaluationDataByIdForOwner(7, "user-1")).thenReturn(null)

        val response = controller.updateBpmnDatasetName(7, UpdateTestcaseNameRequest("new"), exchangeAs("user-1"))

        assertEquals(HttpStatus.NOT_FOUND, response.statusCode)
        verify(evalRepo, never()).updateEvaluationDataName(any(), anyOrNull(), any())
    }

    @Test
    fun `renaming an owned test case passes the owner to the update`() {
        val owned = evalData(7, 1)
        whenever(evalRepo.getEvaluationDataByIdForOwner(7, "user-1")).thenReturn(owned)
        whenever(evalRepo.updateEvaluationDataName(7, "new", "user-1")).thenReturn(1)

        val response = controller.updateBpmnDatasetName(7, UpdateTestcaseNameRequest("new"), exchangeAs("user-1"))

        assertEquals(HttpStatus.OK, response.statusCode)
        verify(evalRepo).updateEvaluationDataName(7, "new", "user-1")
    }

    @Test
    fun `dpo is forbidden from renaming a test case`() {
        val ex = assertThrows(ResponseStatusException::class.java) {
            controller.updateBpmnDatasetName(7, UpdateTestcaseNameRequest("new"), exchangeAs("user-1", griplRole = "dpo"))
        }
        assertEquals(HttpStatus.FORBIDDEN, ex.statusCode)
        verify(evalRepo, never()).updateEvaluationDataName(any(), anyOrNull(), any())
    }

    @Test
    fun `researcher and admin can set supported languages`() {
        for (role in listOf("researcher", "admin")) {
            for (language in listOf("de", "en", "und")) {
                whenever(
                    evalRepo.updateEvaluationDataLanguage(7, language, "user-1")
                ).thenReturn(1)

                val response = controller.updateTestcaseLanguage(
                    7,
                    UpdateTestcaseLanguageRequest(" ${language.uppercase()} "),
                    exchangeAs("user-1", griplRole = role)
                ).block()!!

                assertEquals(HttpStatus.NO_CONTENT, response.statusCode)
            }
        }
    }

    @Test
    fun `language update returns 404 for a missing or foreign test case`() {
        whenever(
            evalRepo.updateEvaluationDataLanguage(7, "en", "user-1")
        ).thenReturn(0)

        val response = controller.updateTestcaseLanguage(
            7,
            UpdateTestcaseLanguageRequest("en"),
            exchangeAs("user-1")
        ).block()!!

        assertEquals(HttpStatus.NOT_FOUND, response.statusCode)
        verify(evalRepo).updateEvaluationDataLanguage(7, "en", "user-1")
    }

    @Test
    fun `unsupported and blank language codes are rejected`() {
        for (language in listOf("", "   ", "fr", "english")) {
            val exception = assertThrows(ResponseStatusException::class.java) {
                controller.updateTestcaseLanguage(
                    7,
                    UpdateTestcaseLanguageRequest(language),
                    exchangeAs("user-1")
                ).block()
            }

            assertEquals(HttpStatus.BAD_REQUEST, exception.statusCode)
        }

        verify(evalRepo, never()).updateEvaluationDataLanguage(any(), any(), any())
    }

    @Test
    fun `unprivileged or missing roles cannot change the language`() {
        for (role in listOf("dpo", "end-user", null)) {
            val exception = assertThrows(ResponseStatusException::class.java) {
                controller.updateTestcaseLanguage(
                    7,
                    UpdateTestcaseLanguageRequest("en"),
                    exchangeAs("user-1", griplRole = role)
                ).block()
            }

            assertEquals(HttpStatus.FORBIDDEN, exception.statusCode)
        }

        verify(evalRepo, never()).updateEvaluationDataLanguage(any(), any(), any())
    }

}
