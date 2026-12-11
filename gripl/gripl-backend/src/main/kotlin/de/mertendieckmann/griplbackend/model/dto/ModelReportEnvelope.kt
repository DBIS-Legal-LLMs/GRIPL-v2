package de.mertendieckmann.griplbackend.model.dto

import java.nio.charset.StandardCharsets
import java.util.Base64

data class ModelReportEnvelope(
    val modelLabel: String,
    val report: EvaluationReport,
    val runNumber: Int = 1,
    val promptInfo: PromptInfo? = null
)

data class PromptInfo(
    val promptLabel: String?,
    val promptName: String?,
    val versionNumber: Int?,
    val classificationScope: ClassificationScope?,
    val isOverride: Boolean
) {
    fun storageKey(): String = Base64.getUrlEncoder().withoutPadding().encodeToString(
        listOf(
            promptLabel.orEmpty(),
            promptName.orEmpty(),
            versionNumber?.toString().orEmpty(),
            classificationScope?.name.orEmpty(),
            isOverride.toString()
        ).joinToString("\u0000").toByteArray(StandardCharsets.UTF_8)
    )

    fun displayName(): String = when {
        isOverride &&
            !promptName.isNullOrBlank() &&
            versionNumber != null ->
            "$promptName, Version $versionNumber (changed)"

        isOverride && !promptName.isNullOrBlank() ->
            "$promptName (unsaved)"

        isOverride ->
            "Unsaved Prompt"

        promptName != null && versionNumber != null ->
            "$promptName, Version $versionNumber"

        promptName != null ->
            promptName

        else ->
            "Unknown Prompt"
    }
}