package de.lukasbraun.genericregulatories.application

import de.mertendieckmann.griplbackend.model.BpmnElement

class ConformancePromptBuilder {
    fun buildConformancePrompt(
        analysisStrategy: String,
        bpmnElements: Set<BpmnElement>
    ): String = buildString {
        appendLine("Apply the following analysis strategy to the BPMN model.")
        appendLine("Return only valid JSON matching the requested schema.")
        appendLine()
        appendLine("=== ANALYSIS STRATEGY ===")
        appendLine(analysisStrategy)
        appendLine()
        appendLine("=== BPMN MODEL ===")
        bpmnElements.forEach { appendLine("- $it") }
        appendLine()
        appendLine("=== OUTPUT REQUIREMENTS ===")
        appendLine("Assess each relevant BPMN element using only evidence present in the model.")
        appendLine("Do not invent element IDs, facts, or regulatory evidence.")
        appendLine("Return this JSON object:")
        appendLine("""{"elements":[{"id":"<exact BPMN element id>","label":null,"reason":"<evidence-based explanation>","isRelevant":true,"complianceRuleIds":[<matching rule IDs>]}]}""")
        appendLine("CRITICAL RULE FOR complianceRuleIds:")
        appendLine("For the 'complianceRuleIds' field, extract the numeric ID from the [DB_ID: X] tags present in the analysis strategy above.")
        appendLine("NEVER put text or article numbers like 'Art. 5' into the complianceRuleIds array. ONLY use the raw numbers from [DB_ID: X].")
        appendLine("If a rule matches, use its numeric ID. If no supplied rule matches, leave the array completely empty: [].")
        appendLine("Only include elements that are relevant to the regulatory requirements.")
        appendLine("Use an empty elements array when no element is relevant.")






    }
}