package de.mertendieckmann.griplbackend.application.dataset

import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import de.mertendieckmann.griplbackend.model.dto.ExpectedValue

/** Counts critical activities and their predefined GDPR classes within one test case. */
data class ActivityLabelCounts(
    val criticalActivities: Int,
    val perClass: Map<GdprProcessingClass, Int>
) {
    companion object {
        private val classesByName = GdprProcessingClass.entries.associateBy { it.name }

        fun from(
            activityIds: Set<String>,
            expectedValues: List<ExpectedValue>
        ): ActivityLabelCounts {
            val classesByActivity = mutableMapOf<String, MutableSet<GdprProcessingClass>>()

            for (expected in expectedValues) {
                if (expected.value !in activityIds) continue

                // An entry also represents a critical activity when it has no GDPR class.
                val classes = classesByActivity.getOrPut(expected.value) { mutableSetOf() }
                classes.addAll(expected.classification)

                expected.labels
                    .filter { it.predefined }
                    .mapNotNullTo(classes) { classesByName[it.name] }
            }

            return ActivityLabelCounts(
                criticalActivities = classesByActivity.size,
                perClass = GdprProcessingClass.entries.associateWith { gdprClass ->
                    classesByActivity.values.count { gdprClass in it }
                }
            )
        }
    }
}