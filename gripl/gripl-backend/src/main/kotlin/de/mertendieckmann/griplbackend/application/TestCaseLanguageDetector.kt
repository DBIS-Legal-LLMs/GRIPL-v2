package de.mertendieckmann.griplbackend.application

import com.github.pemistahl.lingua.api.Language
import com.github.pemistahl.lingua.api.LanguageDetectorBuilder
import io.camunda.zeebe.model.bpmn.Bpmn
import io.camunda.zeebe.model.bpmn.instance.BaseElement
import io.camunda.zeebe.model.bpmn.instance.TextAnnotation
import io.github.oshai.kotlinlogging.KotlinLogging
import org.camunda.bpm.model.xml.ModelParseException
import org.springframework.stereotype.Service

/**
 * Detects German or English from BPMN names and text annotations.
 * Uses a local detector; no LLM request or API key is required.
 */
@Service
class TestCaseLanguageDetector {
    private val log = KotlinLogging.logger { }

    private val detector = LanguageDetectorBuilder
        .fromLanguages(Language.GERMAN, Language.ENGLISH)
        .withMinimumRelativeDistance(0.10)
        .build()

    /**
     * Returns "de", "en", or "und" when detection is not possible or reliable.
     * XML tags, element IDs and researcher explanations are excluded.
     */
    fun detect(bpmnXml: String): String {
        if (bpmnXml.isBlank()) return "und"

        val text = try {
            extractText(bpmnXml)
        } catch (exception: ModelParseException) {
            log.warn { "Language detection skipped: BPMN XML could not be parsed." }
            return "und"
        }

        // A few letters or a generic name such as "Test" are not enough.
        if (text.count { it.isLetter() } < 20) {
            return "und"
        }
        
        return when (detector.detectLanguageOf(text)) {
            Language.GERMAN -> "de"
            Language.ENGLISH -> "en"
            else -> "und"
        }
    }

    /** Collects visible text rather than passing the raw XML to the detector. */
    private fun extractText(bpmnXml: String): String {
        val model = Bpmn.readModelFromStream(bpmnXml.byteInputStream())

        val names = model
            .getModelElementsByType(BaseElement::class.java)
            .mapNotNull { element ->
                element.getAttributeValue("name")
                    ?.trim()
                    ?.takeIf { it.isNotBlank() }
            }

        val annotations = model
            .getModelElementsByType(TextAnnotation::class.java)
            .mapNotNull { annotation ->
                annotation.textContent
                    ?.trim()
                    ?.takeIf { it.isNotBlank() }
            }

        return (names + annotations)
            .distinct()
            .joinToString(" ")
            .replace(Regex("\\s+"), " ")
            .take(20_000)
    }
}