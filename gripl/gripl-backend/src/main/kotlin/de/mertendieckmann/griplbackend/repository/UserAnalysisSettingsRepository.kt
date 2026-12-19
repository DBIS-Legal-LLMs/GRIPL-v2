package de.mertendieckmann.griplbackend.repository

import de.mertendieckmann.griplbackend.model.dto.RagMode
import de.mertendieckmann.griplbackend.model.dto.UserAnalysisSettings
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.RowMapper
import org.springframework.stereotype.Repository

@Repository
class UserAnalysisSettingsRepository(
    private val jdbc: JdbcTemplate
) {

    private val mapper = RowMapper { rs, _ ->
        UserAnalysisSettings(
            llmBaseUrl = rs.getString("llm_base_url"),
            modelName = rs.getString("model_name"),
            seed = rs.getObject("seed") as Int?,
            temperature = rs.getDouble("temperature"),
            topP = rs.getDouble("top_p"),
            useRag = rs.getBoolean("use_rag"),
            ragMode = RagMode.fromString(rs.getString("rag_mode")),
            configured = true
        )
    }

    fun findByOwner(ownerUserId: String): UserAnalysisSettings? =
        jdbc.query("SELECT * FROM user_analysis_settings WHERE owner_user_id = ?", mapper, ownerUserId)
            .firstOrNull()

    fun findDefaultPromptVersionId(ownerUserId: String): Long? =
        jdbc.queryForObject(
            "SELECT default_prompt_version_id FROM user_analysis_settings WHERE owner_user_id = ?",
            Long::class.java,
            ownerUserId
        )

    fun setDefaultPromptVersion(ownerUserId: String, promptVersionId: Long) {
        jdbc.update(
            """
            INSERT INTO user_analysis_settings (owner_user_id, default_prompt_version_id)
            VALUES (?, ?)
            ON CONFLICT (owner_user_id) DO UPDATE SET
                default_prompt_version_id = EXCLUDED.default_prompt_version_id,
                updated_at = now()
            """.trimIndent(),
            ownerUserId,
            promptVersionId
        )
    }

    fun isPromptVersionInUse(promptVersionId: Long): Boolean =
        jdbc.queryForObject(
            "SELECT EXISTS (SELECT 1 FROM user_analysis_settings WHERE default_prompt_version_id = ?)",
            Boolean::class.java,
            promptVersionId
        ) ?: false

    fun upsert(ownerUserId: String, settings: UserAnalysisSettings) {
        jdbc.update(
            """
            INSERT INTO user_analysis_settings
                (owner_user_id, llm_base_url, model_name, seed, temperature, top_p, use_rag, rag_mode, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, now())
            ON CONFLICT (owner_user_id) DO UPDATE SET
                llm_base_url = EXCLUDED.llm_base_url,
                model_name   = EXCLUDED.model_name,
                seed         = EXCLUDED.seed,
                temperature  = EXCLUDED.temperature,
                top_p        = EXCLUDED.top_p,
                use_rag      = EXCLUDED.use_rag,
                rag_mode     = EXCLUDED.rag_mode,
                updated_at   = now()
            """.trimIndent(),
            ownerUserId,
            settings.llmBaseUrl,
            settings.modelName,
            settings.seed,
            settings.temperature,
            settings.topP,
            settings.useRag,
            settings.ragMode.value
        )
    }
}
