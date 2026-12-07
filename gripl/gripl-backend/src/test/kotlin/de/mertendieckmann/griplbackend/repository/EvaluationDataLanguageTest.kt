package de.mertendieckmann.griplbackend.repository

import de.mertendieckmann.griplbackend.model.dto.EvaluationDataWithOptionalId
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.annotation.Transactional

/**
 * Verifies automatic language persistence and protection of manual overrides.
 */
@SpringBootTest(
    properties = [
        "spring.datasource.url=jdbc:postgresql://localhost:5432/gripl_labels_test",
        "spring.datasource.username=postgres",
        "spring.datasource.password=postgres"
    ]
)
@Transactional
class EvaluationDataLanguageTest(
    @Autowired private val repository: EvaluationDataRepository,
    @Autowired private val jdbc: JdbcTemplate
) {
    private var datasetId: Long = 0

    private val germanName =
        "Die Mitarbeiterin prüft die Patientendaten und sendet " +
            "anschließend eine Bestätigung an die zuständige Abteilung."

    private val englishName =
        "The employee checks the patient information and then sends " +
            "a confirmation to the responsible department."

    @BeforeEach
    fun createDataset() {
        datasetId = jdbc.queryForObject(
            """
            INSERT INTO dataset (name, owner_user_id)
            VALUES ('Language test dataset', 'language-test-user')
            RETURNING id
            """.trimIndent(),
            Long::class.java
        )!!
    }

    private fun model(name: String): String = """
        <?xml version="1.0" encoding="UTF-8"?>
        <bpmn:definitions
            xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
            targetNamespace="http://example.org/language-test">
            <bpmn:process id="Process_1" isExecutable="false">
                <bpmn:task id="Task_1" name="$name"/>
            </bpmn:process>
        </bpmn:definitions>
    """.trimIndent()

    private fun newTestCase(name: String) = EvaluationDataWithOptionalId(
        name = "Language test case",
        bpmnXml = model(name),
        expectedValues = emptyList(),
        datasetId = datasetId.toLong()
    )

    @Test
    fun `new test case stores the detected language`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()

        val loaded = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals("de", loaded.language)
        assertFalse(loaded.languageManuallySet)
    }

    @Test
    fun `imported test case stores the detected language`() {
        val id = repository.insertImportedEvaluationData(
            newTestCase(englishName),
            createdAt = null,
            updatedAt = null
        )

        val loaded = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals("en", loaded.language)
        assertFalse(loaded.languageManuallySet)
    }

    @Test
    fun `import preserves explicitly selected undetermined language`() {
        val id = repository.insertImportedEvaluationData(
            newTestCase(englishName),
            createdAt = null,
            updatedAt = null,
            manualLanguage = "und"
        )

        val loaded = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals("und", loaded.language)
        assertTrue(loaded.languageManuallySet)
    }

    @Test
    fun `changing BPMN text refreshes an automatic language`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()
        val original = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals(
            1,
            repository.updateEvaluationData(
                original.copy(bpmnXml = model(englishName)),
                "language-test-user"
            )
        )

        val updated = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals("en", updated.language)
        assertFalse(updated.languageManuallySet)
    }

    @Test
    fun `changing BPMN text preserves a manually selected language`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()

        assertEquals(
            1,
            repository.updateEvaluationDataLanguage(
                id,
                "de",
                "language-test-user"
            )
        )

        val original = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        repository.updateEvaluationData(
            original.copy(bpmnXml = model(englishName)),
            "language-test-user"
        )

        val updated = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals(model(englishName), updated.bpmnXml)
        assertEquals("de", updated.language)
        assertTrue(updated.languageManuallySet)
    }

    @Test
    fun `updating a test case fills a pending language`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()
        jdbc.update("UPDATE evaluation_data SET language = NULL WHERE id = ?", id)

        val original = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!
        assertNull(original.language)

        repository.updateEvaluationData(original, "language-test-user")

        assertEquals(
            "de",
            repository.getEvaluationDataByIdForOwner(
                id, "language-test-user"
            )!!.language
        )
    }

    @Test
    fun `another user cannot change a test case language`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()

        assertEquals(
            0,
            repository.updateEvaluationDataLanguage(id, "en", "another-user")
        )

        val unchanged = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals("de", unchanged.language)
        assertFalse(unchanged.languageManuallySet)
    }

    @Test
    fun `backfill fills a pending language only once`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()
        val xml = model(germanName)

        jdbc.update("UPDATE evaluation_data SET language = NULL WHERE id = ?", id)

        assertTrue(
            repository.findPendingLanguageDetections(id - 1)
                .any { it.first == id }
        )

        assertEquals(1, repository.fillPendingLanguage(id, xml, "de"))
        assertEquals(0, repository.fillPendingLanguage(id, xml, "en"))

        assertFalse(
            repository.findPendingLanguageDetections(id - 1)
                .any { it.first == id }
        )

        val loaded = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals("de", loaded.language)
        assertFalse(loaded.languageManuallySet)
    }

    @Test
    fun `backfill does not overwrite a manual correction made after reading`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()
        val xml = model(germanName)

        jdbc.update("UPDATE evaluation_data SET language = NULL WHERE id = ?", id)

        val pending = repository.findPendingLanguageDetections(id - 1)
            .single { it.first == id }

        assertEquals(
            1,
            repository.updateEvaluationDataLanguage(
                id, "en", "language-test-user"
            )
        )

        assertEquals(
            0,
            repository.fillPendingLanguage(pending.first, pending.second, "de")
        )

        val loaded = repository.getEvaluationDataByIdForOwner(
            id, "language-test-user"
        )!!

        assertEquals(xml, loaded.bpmnXml)
        assertEquals("en", loaded.language)
        assertTrue(loaded.languageManuallySet)
    }

    @Test
    fun `backfill rejects a result for an outdated BPMN version`() {
        val id = repository.insertEvaluationData(newTestCase(germanName))!!.toLong()
        val originalXml = model(germanName)
        val changedXml = model(englishName)

        jdbc.update(
            """
            UPDATE evaluation_data
            SET bpmn_xml = ?, language = NULL
            WHERE id = ?
            """.trimIndent(),
            changedXml,
            id
        )

        assertEquals(
            0,
            repository.fillPendingLanguage(id, originalXml, "de")
        )
        assertNull(
            repository.getEvaluationDataByIdForOwner(
                id, "language-test-user"
            )!!.language
        )

        // A later pass may detect the language from the changed model.
        assertEquals(
            1,
            repository.fillPendingLanguage(id, changedXml, "en")
        )
        assertEquals(
            "en",
            repository.getEvaluationDataByIdForOwner(
                id, "language-test-user"
            )!!.language
        )
    }

}