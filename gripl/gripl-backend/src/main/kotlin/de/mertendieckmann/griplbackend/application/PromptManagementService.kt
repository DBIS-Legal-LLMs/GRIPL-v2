package de.mertendieckmann.griplbackend.application

import de.mertendieckmann.griplbackend.model.dto.ClassificationScope
import de.mertendieckmann.griplbackend.model.dto.DefaultPromptSelection
import de.mertendieckmann.griplbackend.model.dto.DefaultPromptSelectionOverview
import de.mertendieckmann.griplbackend.model.dto.Prompt
import de.mertendieckmann.griplbackend.model.dto.PromptMetadata
import de.mertendieckmann.griplbackend.model.dto.PromptSelectionOption
import de.mertendieckmann.griplbackend.model.dto.PromptVersion
import de.mertendieckmann.griplbackend.model.dto.PromptVersionSelectionOption
import de.mertendieckmann.griplbackend.model.dto.Variable
import de.mertendieckmann.griplbackend.repository.PromptRepository
import de.mertendieckmann.griplbackend.repository.PromptVersionRepository
import de.mertendieckmann.griplbackend.repository.UserAnalysisSettingsRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

/**
 * Service for managing the prompt library.
 *
 * Coordinates prompt and prompt-version use cases for the frontend, including
 * creation, renaming, versioning, deletion, and selecting the default version,
 * by delegating persistence operations to the prompt repositories and handling
 * business logic.
 */
@Service
class PromptManagementService(
    val promptRepository: PromptRepository,
    val promptVersionRepository: PromptVersionRepository,
    val userAnalysisSettingsRepository: UserAnalysisSettingsRepository
) {
    /**
     * Creates a new prompt with the given name and returns the newly created prompt.
     *
     * @param promptName The name of the prompt to create
     * @return The newly created prompt
     * @throws IllegalArgumentException if the prompt name is blank
     * @throws IllegalStateException if the prompt could not be retrieved after creation
     */
    @Transactional
    fun createPrompt(promptName: String, ownerUserId: String): Prompt {
        require(promptName.isNotBlank()) { "Prompt name must not be blank" }

        val promptId = promptRepository.createPrompt(promptName, ownerUserId)
        return promptRepository.getPromptByIdVisibleTo(promptId, ownerUserId)
            ?: throw IllegalStateException("Prompt with ID $promptId was created but could not be retrieved")
    }

    /**
     * Creates a new prompt version for the given prompt and returns the newly created prompt version.
     *
     * @param promptId The ID of the parent prompt
     * @param template The prompt template text
     * @param variables The variables used by the prompt
     * @param classificationScope The classification scope for this version
     * @param commitMessage The description of this version
     * @return The newly created prompt version
     * @throws IllegalArgumentException if the template or commit message is blank
     * @throws PromptNotFoundException if the parent prompt does not exist
     * @throws IllegalStateException if the prompt version could not be retrieved after creation
     */
    @Transactional
    fun createPromptVersion(
        promptId: Long,
        template: String,
        variables: List<Variable>,
        classificationScope: ClassificationScope,
        commitMessage: String,
        ownerUserId: String
    ): PromptVersion {
        require(template.isNotBlank()) { "Template must not be blank" }
        PromptTemplateRenderer.validate(template)
        require(commitMessage.isNotBlank()) { "Commit message must not be blank" }

        val prompt = promptRepository.getPromptByIdVisibleTo(promptId, ownerUserId)
        if (prompt == null || prompt.isBuiltIn) {
            throw PromptNotFoundException(promptId)
        }

        val nextVersionNumber = (promptVersionRepository.getLatestPromptVersionNumber(promptId) ?: 0) + 1

        val promptVersionId = promptVersionRepository.createPromptVersion(
            promptId,
            nextVersionNumber,
            template,
            variables,
            classificationScope,
            commitMessage
        )
        return promptVersionRepository.getPromptVersionByIdVisibleTo(promptVersionId, ownerUserId)
            ?: throw IllegalStateException("Prompt version with ID $promptVersionId was created but could not be retrieved")
    }

    /**
     * Renames an existing prompt.
     *
     * @param promptId The ID of the prompt to rename
     * @param newName The new name for the prompt
     * @throws IllegalArgumentException if the new name is blank
     * @throws PromptNotFoundException if the prompt does not exist
     */
    fun renamePrompt(promptId: Long, newName: String, ownerUserId: String) {
        require(newName.isNotBlank()) { "New prompt name must not be blank" }

        if (promptRepository.updatePromptName(promptId, ownerUserId, newName) != 1) {
            throw PromptNotFoundException(promptId)
        }
    }

    /**
     * Deletes a prompt and all its versions.
     *
     * @param promptId The ID of the prompt to delete
     */
    fun deletePrompt(promptId: Long, ownerUserId: String) {
        if (promptRepository.deletePrompt(promptId, ownerUserId) != 1) {
            throw PromptNotFoundException(promptId)
        }
    }

    /**
     * Deletes a prompt version, but only if it is the latest version.
     *
     * @param promptVersionId The ID of the prompt version to delete
     * @throws PromptVersionConflictException if the version is not the latest version
     */
    @Transactional
    fun deletePromptVersion(promptVersionId: Long, ownerUserId: String) {
        val promptVersionToDelete = promptVersionRepository.getPromptVersionByIdVisibleTo(promptVersionId, ownerUserId)
            ?: throw PromptVersionNotFoundException(promptVersionId)

        val prompt = promptRepository.getPromptByIdVisibleTo(promptVersionToDelete.promptId, ownerUserId)
            ?: throw PromptNotFoundException(promptVersionToDelete.promptId)
        if (prompt.isBuiltIn) {
            throw PromptVersionConflictException("Built-in prompt versions cannot be deleted.")
        }

        if (userAnalysisSettingsRepository.isPromptVersionInUse(promptVersionId)) {
            throw PromptVersionConflictException("Prompt version $promptVersionId is currently selected as a default and cannot be deleted.")
        }

        val latestVersionNumber = promptVersionRepository.getLatestPromptVersionNumber(promptVersionToDelete.promptId)

        if (promptVersionToDelete.versionNumber != latestVersionNumber) {
            throw PromptVersionConflictException("Only the latest version of a prompt can be deleted. Prompt version $promptVersionId is not the latest version.")
        }

        if (promptVersionRepository.deletePromptVersion(promptVersionId, ownerUserId) != 1) {
            throw PromptVersionNotFoundException(promptVersionId)
        }
    }

    /**
     * Sets a prompt version as the default prompt.
     *
     * @param promptVersionId The prompt version to be set as the default
     * @throws IllegalStateException if the version could not be set as default
     */
    @Transactional
    fun setDefaultPromptVersion(promptVersionId: Long, ownerUserId: String) {
        val promptVersion = promptVersionRepository.getPromptVersionByIdVisibleTo(promptVersionId, ownerUserId)
            ?: throw PromptVersionNotFoundException(promptVersionId)

        userAnalysisSettingsRepository.setDefaultPromptVersion(ownerUserId, promptVersion.id)
    }

    /**
     * Returns the currently configured default prompt version or null if no default prompt version has been set.
     *
     * @return The default PromptVersion or null if no default prompt version has been set
     */
    fun getDefaultPromptVersion(ownerUserId: String): PromptVersion? =
        promptVersionRepository.getDefaultPromptVersion(ownerUserId)

    fun getDefaultPromptVersion(): PromptVersion? = promptVersionRepository.getFallbackPromptVersion()

    fun getPromptMetadata(promptVersion: PromptVersion): PromptMetadata = PromptMetadata(
        promptId = promptVersion.promptId,
        promptName = getPromptById(promptVersion.promptId).name,
        promptVersionId = promptVersion.id,
        versionNumber = promptVersion.versionNumber
    )

    /**
     * Returns meta information about the prompt versions available for default prompt selection and the
     * currently selected default version. Prompts without versions are not included because they have 
     * no selectable version.
     *
     * @return Overview of selectable prompt versions and the active default selection
     */
    @Transactional(readOnly = true)
    fun getDefaultPromptSelectionOverview(ownerUserId: String): DefaultPromptSelectionOverview {
        val candidates = promptVersionRepository.getDefaultPromptSelectionCandidates(ownerUserId)

        val prompts = candidates
            .groupBy { it.promptId }
            .map { (promptId, promptCandidates) ->
                PromptSelectionOption(
                    promptId = promptId,
                    versions = promptCandidates.map { candidate ->
                        PromptVersionSelectionOption(
                            id = candidate.promptVersionId,
                            versionNumber = candidate.versionNumber
                        )
                    }
                )
            }

        val defaultSelection = (candidates
            .firstOrNull { it.isDefault }
            ?: candidates.firstOrNull { it.isFallback })
            ?.let { candidate ->
                DefaultPromptSelection(
                    promptId = candidate.promptId,
                    promptVersionId = candidate.promptVersionId
                )
            }

        return DefaultPromptSelectionOverview(
            prompts = prompts,
            defaultSelection = defaultSelection
        )
    }

    /**
     * Returns a list of all prompts in the database.
     *
     * @return List of all prompts in the database
     */
    fun getAllPrompts(ownerUserId: String): List<Prompt> = promptRepository.getAllPrompts(ownerUserId)

    /**
     * Returns a list of all prompt versions in the database belonging to a specific prompt.
     *
     * @param promptId The ID of the prompt whose versions are requested
     * @return List of all prompt versions in the database belonging to the specified prompt
     */
    @Transactional(readOnly = true)
    fun getPromptVersionsByPromptId(promptId: Long, ownerUserId: String): List<PromptVersion> {
        if (promptRepository.getPromptByIdVisibleTo(promptId, ownerUserId) == null) {
            throw PromptNotFoundException(promptId)
        }
        return promptVersionRepository.getPromptVersionsByPromptId(promptId, ownerUserId)
    }
    
    fun getPromptVersionById(promptVersionId: Long): PromptVersion = 
        promptVersionRepository.getPromptVersionById(promptVersionId)
            ?: throw PromptVersionNotFoundException(promptVersionId)

    fun getPromptVersionById(promptVersionId: Long, ownerUserId: String): PromptVersion =
        promptVersionRepository.getPromptVersionByIdVisibleTo(promptVersionId, ownerUserId)
            ?: throw PromptVersionNotFoundException(promptVersionId)
            
    fun getPromptById(promptId: Long): Prompt =
        promptRepository.getPromptById(promptId)
            ?: throw PromptNotFoundException(promptId)
}