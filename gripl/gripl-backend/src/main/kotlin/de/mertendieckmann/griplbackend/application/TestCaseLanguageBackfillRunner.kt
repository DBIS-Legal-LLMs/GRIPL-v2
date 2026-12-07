package de.mertendieckmann.griplbackend.application

import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty
import org.springframework.core.annotation.Order
import org.springframework.stereotype.Component

/**
 * Fills pending language metadata after database initialization.
 * Already processed entries are skipped on subsequent application starts.
 */
@Component
@Order(0)
@ConditionalOnProperty(
    name = ["gripl.language-backfill.enabled"],
    havingValue = "true",
    matchIfMissing = true
)
class TestCaseLanguageBackfillRunner(
    private val backfill: TestCaseLanguageBackfill
) : ApplicationRunner {
    private val log = KotlinLogging.logger { }

    override fun run(args: ApplicationArguments) {
        try {
            backfill.run()
        } catch (exception: Exception) {
            log.error(exception) {
                "Initial language detection was interrupted. " +
                    "Remaining pending entries will be retried on the next application start."
            }
        }
    }
}