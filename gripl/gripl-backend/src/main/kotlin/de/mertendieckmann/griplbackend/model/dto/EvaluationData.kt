package de.mertendieckmann.griplbackend.model.dto


import com.fasterxml.jackson.annotation.JsonAlias
import tools.jackson.module.kotlin.jacksonObjectMapper
import tools.jackson.module.kotlin.readValue
import de.mertendieckmann.griplbackend.model.analysis.GdprProcessingClass
import com.fasterxml.jackson.annotation.JsonProperty

data class EvaluationData(
    val id: Long,
    val name: String?,
    val bpmnXml: String,
    val expectedValues: List<ExpectedValue>,
    val datasetId: Long? = null,
    /** Language code; null means that automatic detection is still pending. */
    val language: String? = null,
    /** Prevents automatic detection from overwriting a manual correction. */
    val languageManuallySet: Boolean = false
) {
    /** Number of labels without a GDPR class (binary / legacy labels) */
    val unclassifiedLabelCount: Int
        get() = expectedValues.count { it.classification.isEmpty() }

    companion object {
        private val mapper = jacksonObjectMapper()

        fun fromRow(id: Long, name: String?, bpmnXml: String, expectedJson: String, datasetId: Long?, language: String? = null, languageManuallySet: Boolean = false): EvaluationData {
            val list: List<ExpectedValue> = mapper.readValue(expectedJson)
            return EvaluationData(
                id = id,
                name = name,
                bpmnXml = bpmnXml,
                expectedValues = list,
                datasetId = datasetId,
                language = language,
                languageManuallySet = languageManuallySet
            )
        }
    }
}

data class ExpectedValue(
    val value: String,
    /**
     * Free-text gold-standard explanation for why this element carries the given
     * [classification], authored by a researcher during labeling. Also reused (via
     * [Evaluator][de.mertendieckmann.griplbackend.evaluation.service.Evaluator]
     * implementations) to carry the LLM's own explanation for its actual output when
     * this type represents an evaluation result rather than the gold standard.
     *
     * [JsonAlias] accepts the legacy "reason" JSON key so existing dataset rows
     * stored before this field was renamed continue to deserialize correctly.
     */
    @JsonAlias("reason")
    val explanation: String? = null,
    val classification: List<GdprProcessingClass> = emptyList(), //keep classification for LLM-analysis and evaluation
    
    /**
     * Global labels assigned to this BPMN element.
     * Archived labels remain visible here.
     */
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    val labels: List<LabelAssignment> = emptyList(),

    /**
     * Label IDs explicitly supplied when saving an element.
     *
     * null means that the caller does not manage relational label assignments;
     * an empty list explicitly removes all assignments for this element.
     */
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    val labelIds: List<Long>? = null
)

data class EvaluationDataMeta(
    val id: Long,
    val name: String?,
    val datasetId: Long?,
    val labelCount: Int = 0,
    val unclassifiedLabelCount: Int = 0,
    val language: String? = null,
    val languageManuallySet: Boolean = false
)

data class EvaluationDataWithOptionalId(
    val id: Long? = null,
    val name: String? = null,
    val bpmnXml: String,
    val expectedValues: List<ExpectedValue>,
    val datasetId: Long? = null
)
