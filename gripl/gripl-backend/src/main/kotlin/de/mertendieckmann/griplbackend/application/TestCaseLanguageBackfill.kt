package de.mertendieckmann.griplbackend.application

import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Service

/**
 * Detects languages for existing test cases in bounded batches.
 * Completed or manually corrected entries are never overwritten.
 */
@Service
class TestCaseLanguageBackfill(
    private val repository: EvaluationDataRepository,
    private val detector: TestCaseLanguageDetector
) {
    private val log = KotlinLogging.logger { }

    fun run(): Int {
        var lastId = 0L
        var updatedCount = 0

        while (true) {
            val batch = repository.findPendingLanguageDetections(lastId)
            if (batch.isEmpty()) break

            for ((id, bpmnXml) in batch) {
                val language = detector.detect(bpmnXml)

                updatedCount += repository.fillPendingLanguage(
                    id = id,
                    originalBpmnXml = bpmnXml,
                    language = language
                )

                lastId = id
            }
        }

        log.info {
            "Initial language detection completed for $updatedCount test cases."
        }
        return updatedCount
    }
}