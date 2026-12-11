package de.mertendieckmann.griplbackend.application

import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import com.microsoft.playwright.Browser
import com.microsoft.playwright.BrowserType
import com.microsoft.playwright.Playwright
import jakarta.annotation.PreDestroy
import org.springframework.stereotype.Component

@Component
class PreviewGenerator {

    private val htmlTemplate: String = loadHtmlTemplate()

    // Lazily initialized on first preview request rather than at bean-creation time,
    // so a missing local Playwright browser install doesn't prevent the app from starting.
    private var playwright: Playwright? = null
    private var browser: Browser? = null

    private fun loadHtmlTemplate(): String =
        javaClass.getResource("/PreviewGeneratorTemplate.html")
            ?.readText(Charsets.UTF_8)
            ?: error("PreviewGeneratorTemplate.html nicht gefunden")

    @Synchronized
    private fun getOrCreateBrowser(): Browser {
        browser?.let { return it }

        val pw = Playwright.create()
        playwright = pw
        val newBrowser = pw.chromium().launch(
            BrowserType.LaunchOptions()
                .setHeadless(true)
                .setArgs(listOf(
                    "--no-sandbox",
                    "--disable-setuid-sandbox"
                ))
        )
        browser = newBrowser
        return newBrowser
    }

    @PreDestroy
    fun shutdown() {
        browser?.close()
        playwright?.close()
    }

    // Playwright objects must not be driven from multiple threads concurrently,
    // so access to the single shared browser is serialized here. This still
    // avoids spawning a new Chromium process per request (the previous behavior).
    @Synchronized
    fun convertXmlToSvg(
        bpmnXml: String,
        correctIds: List<String>,
        falsePositiveIds: List<String>,
        falseNegativeIds: List<String>,
        classifications: Map<String, List<String>>? = null,
        theme: String = "light"
    ): String {
        getOrCreateBrowser().newPage().use { page ->
            page.setContent(htmlTemplate)
            page.waitForFunction("() => typeof window.convertBpmn === 'function'")

            val mapper = jacksonObjectMapper()
            val correctIdsJson = mapper.writeValueAsString(correctIds)
            val falsePositiveIdsJson = mapper.writeValueAsString(falsePositiveIds)
            val falseNegativeIdsJson = mapper.writeValueAsString(falseNegativeIds)
            val classificationsJson = mapper.writeValueAsString(classifications)
            val themeJson = mapper.writeValueAsString(theme)

            val result = page.evaluate(
                """xml => window.convertBpmn(xml, $correctIdsJson, $falsePositiveIdsJson, $falseNegativeIdsJson, $classificationsJson, $themeJson)""",
                bpmnXml
            ) as Map<*, *>

            if (result["success"] as? Boolean != true) {
                throw IllegalArgumentException("Ungültiges BPMN XML: ${result["error"] ?: "Unbekannter Fehler"}")
            }
            return result["svg"] as String
        }
    }
}
