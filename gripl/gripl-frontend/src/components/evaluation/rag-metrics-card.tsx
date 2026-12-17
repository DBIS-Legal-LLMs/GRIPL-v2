import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RagSummaryMetrics, TestCaseRagMetrics } from "@/models/dto/ReportData";
import { AlertTriangle } from "lucide-react";

/** True for a warning that says the RAG quality metrics are missing (e.g. the Ragas scoring failed). */
export function isRagMetricsWarning(warning: string): boolean {
    const text = warning.toLowerCase();
    return text.includes("rag") && text.includes("metrics");
}

interface RagMetricsCardProps {
    title?: string;
    summary?: RagSummaryMetrics | null;
    testCase?: TestCaseRagMetrics | null;
    warnings?: string[];
}

/**
 * Displays Ragas retrieval/generation quality metrics:
 *  - Faithfulness (grounding of explanations in retrieved context)
 *  - Context Utilization (how well the LLM used the retrieved context)
 *
 * Accepts either a per-test-case object or an aggregate summary object.
 * When the metrics are missing because the Ragas scoring failed, the backend sends
 * null metrics and the reason in warnings; the warning is shown instead.
 * Renders nothing if there are neither metrics nor such a warning.
 */
export default function RagMetricsCard({ title = "RAG Metrics (Ragas)", summary, testCase, warnings }: RagMetricsCardProps) {
    const faithfulness = summary?.faithfulnessMean ?? testCase?.faithfulness ?? null;
    const contextUtilization = summary?.contextUtilizationMean ?? testCase?.contextUtilization ?? null;

    const hasAny = faithfulness !== null || contextUtilization !== null;

    // Show a note when RAG metrics are missing because of warnings (e.g. Ragas scoring failed):
    // the backend then sends ragMetrics as null and the reason in warnings.
    const ragMetricWarnings = warnings?.filter(isRagMetricsWarning) ?? [];
    const hasRagWarning = ragMetricWarnings.length > 0;

    const fmt = (v: number | null) => (v === null ? "n/a" : v.toFixed(3));
    const pct = (v: number | null) => (v === null ? 0 : Math.max(0, Math.min(1, v)) * 100);

    const samples = summary
        ? `${summary.totalSamples} sample(s) across ${summary.evaluatedTestCases} test case(s)` +
          (summary.failedSamples > 0 ? ` — ${summary.failedSamples} failed` : "")
        : testCase
            ? `${testCase.sampleCount} sample(s)` + (testCase.failedCount > 0 ? ` — ${testCase.failedCount} failed` : "")
            : "";

    const cols = [faithfulness, contextUtilization].filter(v => v !== null).length;

    // If no metrics and no warnings, render nothing
    if (!hasAny && !hasRagWarning) return null;

    return (
        <div>
            {!hasAny && (
                <div className="flex items-center gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{ragMetricWarnings.length > 0
                        ? ragMetricWarnings.join(" ")
                        : "RAG quality metrics are not available for this result."}</span>
                </div>
            )}

            {hasAny && (
                <Card>
                    <CardHeader>
                        <CardTitle>{title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className={`grid grid-cols-1 md:grid-cols-${cols} gap-6`}>
                            {faithfulness !== null && (
                                <div className="text-center">
                                    <div className="text-3xl font-bold text-chart-metric-4">{fmt(faithfulness)}</div>
                                    <div className="text-sm text-muted-foreground">Faithfulness</div>
                                    <Progress value={pct(faithfulness)} className="h-2 mt-2" />
                                </div>
                            )}
                            {contextUtilization !== null && (
                                <div className="text-center">
                                    <div className="text-3xl font-bold text-chart-metric-3">{fmt(contextUtilization)}</div>
                                    <div className="text-sm text-muted-foreground">Context Utilization</div>
                                    <Progress value={pct(contextUtilization)} className="h-2 mt-2" />
                                </div>
                            )}
                        </div>
                        {samples && (
                            <div className="mt-4 text-xs text-muted-foreground text-center">{samples}</div>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
