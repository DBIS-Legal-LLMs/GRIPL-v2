package de.mertendieckmann.griplbackend.model.dto

data class PromptMetadata(
    val promptId: Long,
    val promptName: String,
    val promptVersionId: Long,
    val versionNumber: Int
)
