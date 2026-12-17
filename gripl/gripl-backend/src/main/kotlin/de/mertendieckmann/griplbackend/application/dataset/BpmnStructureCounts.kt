package de.mertendieckmann.griplbackend.application.dataset

import io.camunda.zeebe.model.bpmn.BpmnModelInstance
import io.camunda.zeebe.model.bpmn.instance.Activity
import io.camunda.zeebe.model.bpmn.instance.DataInputAssociation
import io.camunda.zeebe.model.bpmn.instance.DataObject
import io.camunda.zeebe.model.bpmn.instance.DataObjectReference
import io.camunda.zeebe.model.bpmn.instance.DataOutputAssociation
import io.camunda.zeebe.model.bpmn.instance.Event
import io.camunda.zeebe.model.bpmn.instance.Gateway
import io.camunda.zeebe.model.bpmn.instance.Lane
import io.camunda.zeebe.model.bpmn.instance.MessageFlow
import io.camunda.zeebe.model.bpmn.instance.Participant
import io.camunda.zeebe.model.bpmn.instance.TextAnnotation

/** Counts BPMN elements in one test case for the dataset statistics table. */
data class BpmnStructureCounts(
    val activities: Int,
    val events: Int,
    val dataObjects: Int,
    val dataAssociations: Int,
    val gateways: Int,
    val pools: Int,
    val lanes: Int,
    val messageFlows: Int,
    val annotations: Int
) {
    companion object {
        fun from(model: BpmnModelInstance): BpmnStructureCounts {
            // The reference table counts both data object definitions and their references.
            val definitions = model.getModelElementsByType(DataObject::class.java).size
            val references = model.getModelElementsByType(DataObjectReference::class.java).size

            val inputAssociations = model.getModelElementsByType(DataInputAssociation::class.java).size
            val outputAssociations = model.getModelElementsByType(DataOutputAssociation::class.java).size

            return BpmnStructureCounts(
                activities = model.getModelElementsByType(Activity::class.java).size,
                events = model.getModelElementsByType(Event::class.java).size,
                dataObjects = definitions + references,
                dataAssociations = inputAssociations + outputAssociations,
                gateways = model.getModelElementsByType(Gateway::class.java).size,
                pools = model.getModelElementsByType(Participant::class.java).size,
                lanes = model.getModelElementsByType(Lane::class.java).size,
                messageFlows = model.getModelElementsByType(MessageFlow::class.java).size,
                annotations = model.getModelElementsByType(TextAnnotation::class.java).size
            )
        }
    }
}