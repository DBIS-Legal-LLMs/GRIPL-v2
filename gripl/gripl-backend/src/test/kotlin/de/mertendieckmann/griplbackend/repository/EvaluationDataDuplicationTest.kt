package de.mertendieckmann.griplbackend.repository

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import de.mertendieckmann.griplbackend.model.dto.EvaluationDataWithOptionalId
import de.mertendieckmann.griplbackend.model.dto.ExpectedValue
import de.mertendieckmann.griplbackend.application.dataset.DatasetDuplicationService
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.transaction.annotation.Transactional

/**
 * Verifies copying of test cases, ownership checks and independent label assignments.
 * Changes made by each test are rolled back.
 */
@SpringBootTest(
    properties = [
        "spring.datasource.url=jdbc:postgresql://localhost:5432/gripl_labels_test",
        "spring.datasource.username=postgres",
        "spring.datasource.password=postgres"
    ]
)
@Transactional
class EvaluationDataDuplicationTest(
    @Autowired private val repository: EvaluationDataRepository,
    @Autowired private val labels: LabelRepository,
    @Autowired private val jdbc: JdbcTemplate,
    @Autowired private val datasetDuplicationService: DatasetDuplicationService
) {
    private fun createDataset(owner: String): Long =
        jdbc.queryForObject(
            """
            INSERT INTO dataset (name, owner_user_id)
            VALUES ('Duplication test', ?)
            RETURNING id
            """.trimIndent(),
            Long::class.java,
            owner
        )!!

    private fun createTestCase(datasetId: Long): Long =
        repository.insertEvaluationData(
            EvaluationDataWithOptionalId(
                name = "Appointment booking",
                bpmnXml = "<definitions />",
                expectedValues = listOf(
                    ExpectedValue(
                        value = "Activity_A",
                        explanation = "Collects patient information",
                        classification = listOf(GdprProcessingClass.COLLECTION)
                    )
                ),
                datasetId = datasetId
            )
        )!!.toLong()

    @Test
    fun `copy preserves content and active and archived label assignments`() {
        val sourceDataset = createDataset("user-1")
        val targetDataset = createDataset("user-1")
        val sourceId = createTestCase(sourceDataset)

        val active = labels.create(
            "Duplication active label", "Active label", "#ff0000", "user-1"
        )
        val archived = labels.create(
            "Duplication archived label", "Archived label", "#00ff00", "user-1"
        )

        for (labelId in listOf(active.id, archived.id)) {
            jdbc.update(
                """
                INSERT INTO evaluation_data_label
                    (evaluation_data_id, element_id, label_id)
                VALUES (?, 'Activity_A', ?)
                """.trimIndent(),
                sourceId,
                labelId
            )
        }
        labels.softDelete(archived.id, "admin-1")

        val original = repository.getEvaluationDataByIdForOwner(sourceId, "user-1")!!
        val copiedId = repository.duplicateEvaluationData(
            sourceId, targetDataset, "user-1"
        )!!.toLong()
        val copy = repository.getEvaluationDataByIdForOwner(copiedId, "user-1")!!

        assertNotEquals(sourceId, copiedId)
        assertEquals("Appointment booking (copy)", copy.name)
        assertEquals(targetDataset, copy.datasetId)
        assertEquals(original.bpmnXml, copy.bpmnXml)
        assertEquals(original.expectedValues, copy.expectedValues)

        val copiedLabels = copy.expectedValues.single().labels
        assertEquals(3, copiedLabels.size)
        assertEquals(
            setOf("COLLECTION", active.name, archived.name),
            copiedLabels.map { it.name }.toSet()
        )
        assertNotNull(copiedLabels.single { it.id == archived.id }.deletedAt)

        // Removing an assignment from the copy must not affect the original.
        jdbc.update(
            """
            DELETE FROM evaluation_data_label
            WHERE evaluation_data_id = ? AND label_id = ?
            """.trimIndent(),
            copiedId,
            active.id
        )

        val reloadedOriginal =
            repository.getEvaluationDataByIdForOwner(sourceId, "user-1")!!
        val reloadedCopy =
            repository.getEvaluationDataByIdForOwner(copiedId, "user-1")!!

        assertTrue(reloadedOriginal.expectedValues.single().labels.any { it.id == active.id })
        assertFalse(reloadedCopy.expectedValues.single().labels.any { it.id == active.id })
    }

    @Test
    fun `copy rejects foreign sources and targets without inserting rows`() {
        val ownDataset = createDataset("user-1")
        val foreignDataset = createDataset("user-2")
        val ownTestCase = createTestCase(ownDataset)
        val foreignTestCase = createTestCase(foreignDataset)
        val countBefore = jdbc.queryForObject(
            "SELECT COUNT(*) FROM evaluation_data", Long::class.java
        )

        assertNull(repository.duplicateEvaluationData(foreignTestCase, ownDataset, "user-1"))
        assertNull(repository.duplicateEvaluationData(ownTestCase, foreignDataset, "user-1"))
        assertNull(repository.duplicateEvaluationData(-1, ownDataset, "user-1"))
        assertNull(repository.duplicateEvaluationData(ownTestCase, -1, "user-1"))

        assertEquals(
            countBefore,
            jdbc.queryForObject("SELECT COUNT(*) FROM evaluation_data", Long::class.java)
        )
    }

    @Test
    fun `test case can be duplicated into its original dataset`() {
        val datasetId = createDataset("user-1")
        val sourceId = createTestCase(datasetId)

        val copiedId = repository.duplicateEvaluationData(
            sourceId, datasetId, "user-1"
        )!!.toLong()
        val copy = repository.getEvaluationDataByIdForOwner(copiedId, "user-1")!!

        assertNotEquals(sourceId, copiedId)
        assertEquals(datasetId, copy.datasetId)
    }

    @Test
    fun `dataset copy preserves description test case names and label assignments`() {
        val sourceDataset = createDataset("user-1")
        jdbc.update(
            "UPDATE dataset SET description = ? WHERE id = ?",
            "Dataset description",
            sourceDataset
        )

        val firstTestCase = createTestCase(sourceDataset)
        createTestCase(sourceDataset)

        val archivedLabel = labels.create(
            "Dataset copy archived label",
            "Must remain assigned in the copy",
            "#00ff00",
            "user-1"
        )
        jdbc.update(
            """
            INSERT INTO evaluation_data_label
                (evaluation_data_id, element_id, label_id)
            VALUES (?, 'Activity_A', ?)
            """.trimIndent(),
            firstTestCase,
            archivedLabel.id
        )
        labels.softDelete(archivedLabel.id, "admin-1")

        val sourceIds = repository.getEvaluationDataIdsForDatasetAndOwner(
            sourceDataset, "user-1"
        )
        val originals = sourceIds.map {
            repository.getEvaluationDataByIdForOwner(it, "user-1")!!
        }

        val copiedDataset = datasetDuplicationService.duplicateDataset(
            sourceDataset, "user-1"
        )!!

        assertNotEquals(sourceDataset, copiedDataset)
        assertEquals(
            "Duplication test (copy)",
            jdbc.queryForObject(
                "SELECT name FROM dataset WHERE id = ?",
                String::class.java,
                copiedDataset
            )
        )
        assertEquals(
            "Dataset description",
            jdbc.queryForObject(
                "SELECT description FROM dataset WHERE id = ?",
                String::class.java,
                copiedDataset
            )
        )

        val copiedIds = repository.getEvaluationDataIdsForDatasetAndOwner(
            copiedDataset, "user-1"
        )
        assertEquals(2, copiedIds.size)
        assertTrue(copiedIds.none { it in sourceIds })

        originals.zip(copiedIds).forEach { (original, copiedId) ->
            val copy = repository.getEvaluationDataByIdForOwner(
                copiedId, "user-1"
            )!!

            assertEquals(original.name, copy.name)
            assertEquals(original.bpmnXml, copy.bpmnXml)
            assertEquals(original.expectedValues, copy.expectedValues)
            assertEquals(copiedDataset, copy.datasetId)
        }

        assertEquals(
            sourceIds,
            repository.getEvaluationDataIdsForDatasetAndOwner(
                sourceDataset, "user-1"
            )
        )
        assertNull(
            datasetDuplicationService.duplicateDataset(copiedDataset, "user-2")
        )
    }

    @Test
    fun `empty dataset can be duplicated`() {
        val sourceDataset = createDataset("user-1")

        val copiedDataset = datasetDuplicationService.duplicateDataset(
            sourceDataset, "user-1"
        )!!

        assertNotEquals(sourceDataset, copiedDataset)
        assertTrue(
            repository.getEvaluationDataIdsForDatasetAndOwner(
                copiedDataset, "user-1"
            ).isEmpty()
        )
    }

    @Test
    fun `missing and foreign datasets cannot be duplicated`() {
        val foreignDataset = createDataset("user-2")
        val countBefore = jdbc.queryForObject(
            "SELECT COUNT(*) FROM dataset", Long::class.java
        )

        assertNull(
            datasetDuplicationService.duplicateDataset(foreignDataset, "user-1")
        )
        assertNull(
            datasetDuplicationService.duplicateDataset(-1, "user-1")
        )

        assertEquals(
            countBefore,
            jdbc.queryForObject("SELECT COUNT(*) FROM dataset", Long::class.java)
        )
    }
}