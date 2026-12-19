package de.mertendieckmann.griplbackend.repository

import de.mertendieckmann.griplbackend.model.dto.ClassificationScope
import de.mertendieckmann.griplbackend.model.dto.DefaultPromptSelectionCandidate
import de.mertendieckmann.griplbackend.model.dto.PromptVersion
import de.mertendieckmann.griplbackend.model.dto.Variable
import org.postgresql.util.PGobject
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository
import tools.jackson.databind.ObjectMapper

/**
 * Repository for managing prompt versions.
 *
 * Provides methods to retrieve prompt version history, retrieve a single version,
 * create new versions, manage the default version, and delete versions from the database.
 */
@Repository
class PromptVersionRepository(
    private val jdbc: JdbcTemplate,
    private val objectMapper: ObjectMapper
) {
    private companion object {
        const val PROMPT_VERSION_COLUMNS = """
            pv.id,
            pv.prompt_id,
            pv.version_number,
            pv.template,
            pv.variables,
            pv.classification_scope,
            pv.commit_message,
            pv.created_at
        """
    }

    private val mapper = RowMapper { rs, _ ->
        PromptVersion.fromRow(
            id = rs.getLong("id"),
            promptId = rs.getLong("prompt_id"),
            versionNumber = rs.getInt("version_number"),
            template = rs.getString("template"),
            variablesJson = rs.getString("variables"),
            classificationScopeRaw = rs.getString("classification_scope"),
            commitMessage = rs.getString("commit_message"),
            createdAt = rs.getString("created_at")
        )
    }

    /**
     * Returns a List of all versions for a single prompt, ordered by descending version number.
     *
     * @param promptId The ID of the prompt whose versions should be loaded
     * @return List of prompt versions for the given prompt
     */
    fun getPromptVersionsByPromptId(promptId: Long, ownerUserId: String): List<PromptVersion> {
        val sql = """
                 SELECT $PROMPT_VERSION_COLUMNS
            FROM prompt_version pv
            JOIN prompt p ON p.id = pv.prompt_id
            LEFT JOIN user_analysis_settings uas ON uas.owner_user_id = ?
            WHERE pv.prompt_id = ?
              AND (p.is_builtin = TRUE OR p.owner_user_id = ?)
            ORDER BY pv.version_number DESC
        """.trimIndent()
        return jdbc.query(sql, mapper, ownerUserId, promptId, ownerUserId)
    }

    /**
     * Returns a single prompt version by its ID or null if not found.
     *
     * @param id The ID of the prompt version
     * @return The prompt version if found, otherwise null
     */
    fun getPromptVersionById(id: Long): PromptVersion? {
        val sql = "SELECT $PROMPT_VERSION_COLUMNS FROM prompt_version pv WHERE pv.id = ?"
        return jdbc.query(sql, mapper, id).firstOrNull()
    }

    fun getPromptVersionByIdVisibleTo(id: Long, ownerUserId: String): PromptVersion? {
        val sql = """
                 SELECT $PROMPT_VERSION_COLUMNS
            FROM prompt_version pv
            JOIN prompt p ON p.id = pv.prompt_id
            LEFT JOIN user_analysis_settings uas ON uas.owner_user_id = ?
            WHERE pv.id = ?
              AND (p.is_builtin = TRUE OR p.owner_user_id = ?)
        """.trimIndent()
        return jdbc.query(sql, mapper, ownerUserId, id, ownerUserId).firstOrNull()
    }

    /**
     * Returns the latest version number for a given prompt or null if no versions exist.
     *
     * @param promptId The ID of the parent prompt
     * @return The latest version number, or null if no versions of this prompt exist
     */
    fun getLatestPromptVersionNumber(promptId: Long): Int? {
        val sql = "SELECT MAX(version_number) FROM prompt_version WHERE prompt_id = ?"
        return jdbc.queryForObject(sql, Int::class.java, promptId)
    }


    /**
     * Creates a new prompt version and returns its generated ID.
     *
     * @param promptId The ID of the parent prompt to which this version belongs
     * @param versionNumber The version number to store
     * @param template The prompt template text
     * @param variables The list of variables used by this version
     * @param classificationScope The classification scope for this version
     * @param commitMessage The commit message for this version
     * @return The generated ID of the newly created prompt version
     * @throws IllegalStateException if the database did not return an ID for the newly created prompt version
     */
    fun createPromptVersion(
        promptId: Long,
        versionNumber: Int,
        template: String,
        variables: List<Variable>,
        classificationScope: ClassificationScope,
        commitMessage: String
    ): Long {
        val variablesJson = objectMapper.writeValueAsString(variables)
        val variablesValue = PGobject().apply {
            type = "jsonb"
            value = variablesJson
        }
        val classificationScopeRaw = classificationScope.name
        val sql = """
            INSERT INTO prompt_version (
                prompt_id, 
                version_number, 
                template, 
                variables, 
                classification_scope, 
                commit_message)
            VALUES (?, ?, ?, ?::jsonb, ?::classification_scope, ?)
            RETURNING id
        """.trimIndent()

        return jdbc.queryForObject(
            sql,
            Long::class.java,
            promptId,
            versionNumber,
            template,
            variablesValue,
            classificationScopeRaw,
            commitMessage
        ) ?: throw IllegalStateException("Database did not return an ID for the created prompt version.")
    }

    /**
     * Returns the default prompt version or null if no default version is set.
     *
     * @return The default prompt version if set, otherwise null
     */
    fun getDefaultPromptVersion(ownerUserId: String): PromptVersion? {
        val sql = """
                 SELECT $PROMPT_VERSION_COLUMNS
            FROM prompt_version pv
            JOIN prompt p ON p.id = pv.prompt_id
            WHERE pv.id = COALESCE(
                (SELECT default_prompt_version_id
                 FROM user_analysis_settings
                 WHERE owner_user_id = ?),
                (SELECT id
                 FROM prompt_version
                 WHERE is_fallback = TRUE
                 ORDER BY id
                 LIMIT 1)
            )
              AND (p.is_builtin = TRUE OR p.owner_user_id = ?)
        """.trimIndent()
        return jdbc.query(sql, mapper, ownerUserId, ownerUserId).firstOrNull()
    }

    fun getFallbackPromptVersion(): PromptVersion? {
        val sql = """
                 SELECT $PROMPT_VERSION_COLUMNS
            FROM prompt_version pv
            JOIN prompt p ON p.id = pv.prompt_id
            WHERE pv.is_fallback = TRUE
            ORDER BY pv.id
            LIMIT 1
        """.trimIndent()
        return jdbc.query(sql, mapper).firstOrNull()
    }

    /**
     * Returns the lightweight prompt version data required to build the DefaultPromptSelectionOverview.
     *
     * @return A list of default prompt selection candidates, ordered by prompt ID and descending version number
     */
    fun getDefaultPromptSelectionCandidates(ownerUserId: String): List<DefaultPromptSelectionCandidate> {
        val sql = """
            SELECT
                pv.prompt_id,
                pv.id AS prompt_version_id,
                pv.version_number,
                (uas.default_prompt_version_id = pv.id) AS is_default,
                pv.is_fallback
            FROM prompt_version pv
            JOIN prompt p ON p.id = pv.prompt_id
            LEFT JOIN user_analysis_settings uas ON uas.owner_user_id = ?
            WHERE p.is_builtin = TRUE OR p.owner_user_id = ?
            ORDER BY p.created_at ASC, pv.version_number DESC
        """.trimIndent()

        return jdbc.query(sql, { rs, _ ->
            DefaultPromptSelectionCandidate(
                promptId = rs.getLong("prompt_id"),
                promptVersionId = rs.getLong("prompt_version_id"),
                versionNumber = rs.getInt("version_number"),
                isDefault = rs.getBoolean("is_default"),
                isFallback = rs.getBoolean("is_fallback")
            )
        }, ownerUserId, ownerUserId)
    }

    /**
     * Deletes a prompt version by its ID and returns the number of rows deleted.
     *
     * @param id The ID of the prompt version to delete
     * @return The number of rows deleted (0 or 1)
     */
    fun deletePromptVersion(id: Long): Int {
        val sql = "DELETE FROM prompt_version WHERE id = ?"
        return jdbc.update(sql, id)
    }

    fun deletePromptVersion(id: Long, ownerUserId: String): Int {
        val sql = """
            DELETE FROM prompt_version pv
            USING prompt p
            WHERE pv.id = ?
              AND p.id = pv.prompt_id
              AND p.owner_user_id = ?
              AND p.is_builtin = FALSE
        """.trimIndent()
        return jdbc.update(sql, id, ownerUserId)
    }
}