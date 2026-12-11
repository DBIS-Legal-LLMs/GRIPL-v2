package de.mertendieckmann.griplbackend.application.analyzer

import de.mertendieckmann.griplbackend.adapter.rag.RagApiClient
import de.mertendieckmann.griplbackend.config.RagApiProperties
import de.mertendieckmann.griplbackend.model.dto.AnalysisPrompt
import dev.langchain4j.model.chat.ChatModel
import org.springframework.stereotype.Component

@Component
class BpmnAnalyzerFactory(
    private val ragApiClient: RagApiClient,
    private val ragApiProperties: RagApiProperties
) {
    fun createBpmnAnalyzer(chatModel: ChatModel, prompt: AnalysisPrompt): BpmnAnalyzer {
        return PromptBpmnAnalyzer(chatModel, ragApiClient, ragApiProperties, prompt)
    }
}