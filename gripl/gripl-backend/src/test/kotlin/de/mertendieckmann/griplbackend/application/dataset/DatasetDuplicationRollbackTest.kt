package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.dto.EvaluationDataWithOptionalId
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.doThrow
import org.mockito.kotlin.eq
import org.mockito.kotlin.whenever
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean
import java.util.UUID

/**
 * Verifies the service's transaction rollback without an enclosing test transaction.
 */
@SpringBootTest(
    properties = [
        "spring.datasource.url=jdbc:postgresql://localhost:5432/gripl_labels_test",
        "spring.datasource.username=postgres",
        "spring.datasource.password=postgres"
    ]
)
class DatasetDuplicationRollbackTest {

    @Autowired
    private lateinit var service: DatasetDuplicationService

    @Autowired
    private lateinit var jdbc: JdbcTemplate

    @MockitoSpyBean
    private lateinit var repository: EvaluationDataRepository

    @Test
    fun `failure copying the second test case rolls back the entire dataset copy`() {
        val owner = "rollback-test-${UUID.randomUUID()}"

        try {
            val sourceDataset = jdbc.queryForObject(
                """
                INSERT INTO dataset (name, owner_user_id)
                VALUES ('Rollback test', ?)
                RETURNING id
                """.trimIndent(),
                Long::class.java,
                owner
            )!!

            val sourceIds = (1..2).map { number ->
                repository.insertEvaluationData(
                    EvaluationDataWithOptionalId(
                        name = "Test case $number",
                        bpmnXml = "<definitions />",
                        expectedValues = emptyList(),
                        datasetId = sourceDataset
                    )
                )!!.toLong()
            }

            // Keep the first copy real; fail only when copying the second.
            doThrow(IllegalStateException("Simulated copy failure"))
                .whenever(repository).duplicateEvaluationData(
                    eq(sourceIds[1]),
                    any(),
                    eq(owner),
                    eq(true)
                )

            assertThrows(IllegalStateException::class.java) {
                service.duplicateDataset(sourceDataset, owner)
            }

            assertEquals(
                1L,
                jdbc.queryForObject(
                    "SELECT COUNT(*) FROM dataset WHERE owner_user_id = ?",
                    Long::class.java,
                    owner
                )
            )
            assertEquals(
                2L,
                jdbc.queryForObject(
                    """
                    SELECT COUNT(*)
                    FROM evaluation_data ed
                    JOIN dataset d ON d.id = ed.dataset_id
                    WHERE d.owner_user_id = ?
                    """.trimIndent(),
                    Long::class.java,
                    owner
                )
            )
        } finally {
            // Remove only records belonging to this test's unique owner.
            jdbc.update(
                """
                DELETE FROM evaluation_data
                WHERE dataset_id IN (
                    SELECT id FROM dataset WHERE owner_user_id = ?
                )
                """.trimIndent(),
                owner
            )
            jdbc.update("DELETE FROM dataset WHERE owner_user_id = ?", owner)
        }
    }
}