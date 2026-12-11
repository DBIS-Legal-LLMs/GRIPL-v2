package de.mertendieckmann.griplbackend.application.analyzer

import de.mertendieckmann.griplbackend.model.dto.AnalysisResponse
import de.mertendieckmann.griplbackend.model.dto.RagMode

interface BpmnAnalyzer {

    /**
     * @param activitiesOnlyOverride When true, no RAG context is retrieved for
     * other element types.
     */
    fun analyzeBpmnForGdpr(
        bpmnXml: String,
        useRag: Boolean = false,
        ragMode: RagMode = RagMode.HYBRID,
        activitiesOnlyOverride: Boolean? = null
    ): AnalysisResponse
}