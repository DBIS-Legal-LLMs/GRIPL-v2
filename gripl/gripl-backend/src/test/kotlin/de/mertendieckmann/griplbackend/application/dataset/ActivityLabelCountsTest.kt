package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import de.mertendieckmann.griplbackend.model.dto.ExpectedValue
import de.mertendieckmann.griplbackend.model.dto.LabelAssignment
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

class ActivityLabelCountsTest {

    private fun label(id: Long, name: String, predefined: Boolean) =
        LabelAssignment(
            id = id,
            name = name,
            description = "",
            predefined = predefined,
            color = null,
            deletedAt = null
        )

    @Test
    fun `counts custom and binary labels as critical and ignores non-activities`() {
        val counts = ActivityLabelCounts.from(
            activityIds = setOf("Task_custom", "Task_binary", "Task_unlabeled"),
            expectedValues = listOf(
                ExpectedValue(
                    value = "Task_custom",
                    labels = listOf(label(12, "Hospital review", predefined = false))
                ),
                ExpectedValue(value = "Task_binary"),
                ExpectedValue(
                    value = "StartEvent_1",
                    classification = listOf(GdprProcessingClass.ACCESS)
                )
            )
        )

        assertEquals(2, counts.criticalActivities)
        assertEquals(GdprProcessingClass.entries.associateWith { 0 }, counts.perClass)
    }

    @Test
    fun `counts each predefined class once per activity across both label formats`() {
        val collection = GdprProcessingClass.COLLECTION
        val storage = GdprProcessingClass.STORAGE

        val counts = ActivityLabelCounts.from(
            activityIds = setOf("Task_A", "Task_B"),
            expectedValues = listOf(
                ExpectedValue(
                    value = "Task_A",
                    classification = listOf(collection),
                    labels = listOf(
                        label(1, "COLLECTION", predefined = true),
                        label(2, "STORAGE", predefined = true)
                    )
                ),
                ExpectedValue(value = "Task_B", classification = listOf(storage))
            )
        )

        assertEquals(2, counts.criticalActivities)
        assertEquals(1, counts.perClass.getValue(collection))
        assertEquals(2, counts.perClass.getValue(storage))
    }
}