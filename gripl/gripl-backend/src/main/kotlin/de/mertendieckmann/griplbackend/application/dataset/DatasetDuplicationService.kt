package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.repository.DatasetRepository
import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Duplicates an owned dataset together with its test cases and label assignments.
 * The entire operation is rolled back if any copy fails.
 */
@Service
class DatasetDuplicationService(
    private val datasetRepository: DatasetRepository,
    private val evaluationDataRepository: EvaluationDataRepository
) {

    /**
     * Returns the new dataset ID, or null if the source is missing or not owned.
     * Test case names are preserved; only the dataset receives a copy suffix.
     */
    @Transactional
    fun duplicateDataset(sourceId: Long, ownerUserId: String): Long? {
        val original = datasetRepository.getDatasetByIdAndOwner(
            sourceId,
            ownerUserId
        ) ?: return null

        val testCaseIds =
            evaluationDataRepository.getEvaluationDataIdsForDatasetAndOwner(
                sourceId,
                ownerUserId
            )

        val copiedDatasetId = datasetRepository.insertDatasetReturningId(
            name = "${original.name} (copy)",
            description = original.description,
            createdAt = null,
            updatedAt = null,
            ownerUserId = ownerUserId
        )

        testCaseIds.forEach { testCaseId ->
            evaluationDataRepository.duplicateEvaluationData(
                sourceId = testCaseId,
                targetDatasetId = copiedDatasetId,
                ownerUserId = ownerUserId,
                preserveName = true
            ) ?: throw IllegalStateException(
                "Failed to duplicate test case $testCaseId."
            )
        }

        return copiedDatasetId
    }
}