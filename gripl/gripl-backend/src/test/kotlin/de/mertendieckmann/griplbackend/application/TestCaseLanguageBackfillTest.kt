package de.mertendieckmann.griplbackend.application

import de.mertendieckmann.griplbackend.repository.EvaluationDataRepository
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever

/** Verifies batching and handling of concurrent changes during backfill. */
class TestCaseLanguageBackfillTest {
    private val repository = mock<EvaluationDataRepository>()
    private val detector = mock<TestCaseLanguageDetector>()
    private val backfill = TestCaseLanguageBackfill(repository, detector)

    @Test
    fun `processes successive batches and counts saved languages`() {
        whenever(repository.findPendingLanguageDetections(0))
            .thenReturn(
                listOf(
                    4L to "German model",
                    9L to "English model"
                )
            )
        whenever(repository.findPendingLanguageDetections(9))
            .thenReturn(listOf(15L to "Empty model"))
        whenever(repository.findPendingLanguageDetections(15))
            .thenReturn(emptyList())

        whenever(detector.detect("German model")).thenReturn("de")
        whenever(detector.detect("English model")).thenReturn("en")
        whenever(detector.detect("Empty model")).thenReturn("und")

        whenever(repository.fillPendingLanguage(4, "German model", "de"))
            .thenReturn(1)
        whenever(repository.fillPendingLanguage(9, "English model", "en"))
            .thenReturn(1)
        whenever(repository.fillPendingLanguage(15, "Empty model", "und"))
            .thenReturn(1)

        assertEquals(3, backfill.run())

        verify(repository).fillPendingLanguage(4, "German model", "de")
        verify(repository).fillPendingLanguage(9, "English model", "en")
        verify(repository).fillPendingLanguage(15, "Empty model", "und")
        verify(repository).findPendingLanguageDetections(15)
    }

    @Test
    fun `does nothing when no pending test cases remain`() {
        whenever(repository.findPendingLanguageDetections(0))
            .thenReturn(emptyList())

        assertEquals(0, backfill.run())

        verify(detector, never()).detect(any())
        verify(repository, never()).fillPendingLanguage(any(), any(), any())
    }

    @Test
    fun `continues after an entry was changed concurrently`() {
        whenever(repository.findPendingLanguageDetections(0))
            .thenReturn(
                listOf(
                    4L to "Changed model",
                    9L to "Unchanged model"
                )
            )
        whenever(repository.findPendingLanguageDetections(9))
            .thenReturn(emptyList())

        whenever(detector.detect("Changed model")).thenReturn("de")
        whenever(detector.detect("Unchanged model")).thenReturn("en")

        // Zero rows means the model or language changed since it was read.
        whenever(repository.fillPendingLanguage(4, "Changed model", "de"))
            .thenReturn(0)
        whenever(repository.fillPendingLanguage(9, "Unchanged model", "en"))
            .thenReturn(1)

        assertEquals(1, backfill.run())

        verify(repository).fillPendingLanguage(9, "Unchanged model", "en")
        verify(repository).findPendingLanguageDetections(9)
    }
}