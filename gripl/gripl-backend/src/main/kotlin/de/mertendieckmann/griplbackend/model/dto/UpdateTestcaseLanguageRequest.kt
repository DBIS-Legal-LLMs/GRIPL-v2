package de.mertendieckmann.griplbackend.model.dto

/** Input for manually correcting a test case's language. */
data class UpdateTestcaseLanguageRequest(
    val language: String
)