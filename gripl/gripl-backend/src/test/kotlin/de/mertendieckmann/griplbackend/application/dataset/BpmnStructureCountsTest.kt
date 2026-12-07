package de.mertendieckmann.griplbackend.application.dataset

import io.camunda.zeebe.model.bpmn.Bpmn
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Test
import java.io.File

class BpmnStructureCountsTest {

    private fun countsFor(path: String): BpmnStructureCounts {
        val file = File("../../dataset", path)
        val model = file.inputStream().use { Bpmn.readModelFromStream(it) }
        return BpmnStructureCounts.from(model)
    }

    @Test
    fun `counts the elements in the anesthesia model`() {
        val counts = countsFor("hospital/introduce_patient_to_anesthesia.bpmn")

        assertEquals(
            BpmnStructureCounts(
                activities = 8,
                events = 5,
                dataObjects = 10,
                dataAssociations = 7,
                gateways = 8,
                pools = 1,
                lanes = 2,
                messageFlows = 0,
                annotations = 0
            ),
            counts
        )
    }

    @Test
    fun `counts message flows and annotations in the admissions model`() {
        val counts = countsFor("academic operations/numerus_clausus_verfahren.bpmn")

        assertEquals(2, counts.messageFlows)
        assertEquals(4, counts.annotations)
        assertEquals(3, counts.pools)
        assertEquals(0, counts.dataAssociations)
    }
}