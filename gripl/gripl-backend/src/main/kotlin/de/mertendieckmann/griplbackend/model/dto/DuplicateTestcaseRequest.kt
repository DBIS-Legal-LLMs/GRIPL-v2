package de.mertendieckmann.griplbackend.model.dto

/**
 * Identifies the dataset into which an existing test case is duplicated.
 */
data class DuplicateTestcaseRequest(
    val targetDatasetId: Long
)