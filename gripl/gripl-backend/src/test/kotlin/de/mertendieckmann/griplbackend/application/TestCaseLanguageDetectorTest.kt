package de.mertendieckmann.griplbackend.application

import java.io.File
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test

/**
 * Verifies detection from visible BPMN text without a database or API access.
 */
class TestCaseLanguageDetectorTest {
    companion object {
        private val detector = TestCaseLanguageDetector()
    }

    private fun modelWithTaskName(name: String): String = """
        <?xml version="1.0" encoding="UTF-8"?>
        <bpmn:definitions
            xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
            targetNamespace="http://example.org/language-test">
            <bpmn:process id="Process_1" isExecutable="false">
                <bpmn:task id="Task_1" name="$name"/>
            </bpmn:process>
        </bpmn:definitions>
    """.trimIndent()

    @Test
    fun `German BPMN labels are detected as de`() {
        val xml = modelWithTaskName(
            "Die Mitarbeiterin prüft die Patientendaten und sendet " +
                "anschließend eine Bestätigung an die zuständige Abteilung."
        )

        assertEquals("de", detector.detect(xml))
    }

    @Test
    fun `English BPMN labels are detected as en`() {
        val xml = modelWithTaskName(
            "The employee checks the patient information and then sends " +
                "a confirmation to the responsible department."
        )

        assertEquals("en", detector.detect(xml))
    }

    @Test
    fun `English anesthesia model is detected as en`() {
        val model = File("../../dataset/hospital/introduce_patient_to_anesthesia.bpmn")

        assertEquals("en", detector.detect(model.readText()))
    }

    @Test
    fun `short generic names remain undetermined`() {
        assertEquals("und", detector.detect(modelWithTaskName("Test")))
    }

    @Test
    fun `empty input remains undetermined`() {
        assertEquals("und", detector.detect(""))
    }

    @Test
    fun `technical XML names and IDs do not determine the language`() {
        val xml = """
            <?xml version="1.0" encoding="UTF-8"?>
            <bpmn:definitions
                xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                targetNamespace="http://example.org/language-test">
                <bpmn:process
                    id="The_employee_checks_the_patient_information"
                    isExecutable="false">
                    <bpmn:task
                        id="Send_a_confirmation_to_the_responsible_department"/>
                </bpmn:process>
            </bpmn:definitions>
        """.trimIndent()

        assertEquals("und", detector.detect(xml))
    }

    @Test
    fun `text annotations contribute to language detection`() {
        val xml = """
            <?xml version="1.0" encoding="UTF-8"?>
            <bpmn:definitions
                xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                targetNamespace="http://example.org/language-test">
                <bpmn:process id="Process_1" isExecutable="false">
                    <bpmn:textAnnotation id="Annotation_1">
                        <bpmn:text>
                            Die Verarbeitung dieser Patientendaten erfolgt
                            ausschließlich durch die zuständige Mitarbeiterin.
                        </bpmn:text>
                    </bpmn:textAnnotation>
                </bpmn:process>
            </bpmn:definitions>
        """.trimIndent()

        assertEquals("de", detector.detect(xml))
    }
}