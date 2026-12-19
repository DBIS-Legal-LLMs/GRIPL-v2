import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { RagSummaryMetrics, TestCaseRagMetrics } from "@/models/dto/ReportData";
import { AlertTriangle } from "lucide-react";

export type RagMetricsItem = {
    label?: string;
    faithfulness: number | null;
    contextUtilization: number | null;
    samplesText?: string;
};

/** True for a warning that says the RAG quality metrics are missing (e.g. the Ragas scoring failed). */
export function isRagMetricsWarning(warning: string): boolean {
    const text = warning.toLowerCase();
    return text.includes("rag") && text.includes("metrics");
}

interface RagMetricsCardProps {
    title?: string;
    items?: RagMetricsItem[];
    summary?: RagSummaryMetrics | null;
    testCase?: TestCaseRagMetrics | null;
    warnings?: string[];
}

function formatValue(value: number | null) {
    return value === null ? "n/a" : value.toFixed(3);
}

function toProgressValue(value: number | null) {
    return value === null ? 0 : Math.max(0, Math.min(1, value)) * 100;
}

const metricDefinitions = [
    {
        label: "Faithfulness",
        color: "text-chart-metric-4",
        getValue: (item: RagMetricsItem) => item.faithfulness,
    },
    {
        label: "Context Utilization",
        color: "text-chart-metric-3",
        getValue: (item: RagMetricsItem) => item.contextUtilization,
    },
];

/**
 * Displays Ragas retrieval/generation quality metrics:
 *  - Faithfulness (grounding of explanations in retrieved context)
 *  - Context Utilization (how well the LLM used the retrieved context)
 *
 * A/B test-case reports use [items] to render one metric group per prompt.
 * Stored evaluation summaries and individual reports use [summary] or
 * [testCase]. When metrics are missing because Ragas scoring failed, the
 * backend sends null metrics and the reason in [warnings]; that warning is
 * shown instead. The component renders nothing when no metric or warning exists.
 */
export default function RagMetricsCard({ title = "RAG Metrics (Ragas)", items, summary, testCase, warnings }: RagMetricsCardProps) {
    const ragMetricWarnings = warnings?.filter(isRagMetricsWarning) ?? [];

    if (items) {
        const itemsWithMetrics = items.filter(
            (item) => item.faithfulness !== null || item.contextUtilization !== null
        );

        if (itemsWithMetrics.length === 0) return null;

        return (
            <Card>
                <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
                <CardContent>
                    <div className={`grid grid-cols-1 gap-8 ${itemsWithMetrics.length > 1 ? "md:grid-cols-2" : "md:grid-cols-1"}`}>
                        {itemsWithMetrics.map((item) => (
                            <div key={item.label ?? "default"} className="space-y-4">
                                {item.label && <h3 className="text-left text-sm font-semibold">{item.label}</h3>}
                                <div className="grid grid-cols-2 gap-4">
                                    {metricDefinitions.map((metric) => {
                                        const value = metric.getValue(item);
                                        if (value === null) return null;
                                        return (
                                            <div key={`${metric.label}-${item.label ?? "default"}`} className="text-center">
                                                <div className={`text-3xl font-bold ${metric.color}`}>{formatValue(value)}</div>
                                                <div className="text-sm text-muted-foreground">{metric.label}</div>
                                                <Progress value={toProgressValue(value)} className="mt-2 h-2" />
                                            </div>
                                        );
                                    })}
                                </div>
                                {item.samplesText && <div className="text-center text-xs text-muted-foreground">{item.samplesText}</div>}
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        );
    }

    const faithfulness = summary?.faithfulnessMean ?? testCase?.faithfulness ?? null;
    const contextUtilization = summary?.contextUtilizationMean ?? testCase?.contextUtilization ?? null;
    const hasAny = faithfulness !== null || contextUtilization !== null;
    if (!hasAny && ragMetricWarnings.length === 0) return null;

    const samples = summary
        ? `${summary.totalSamples} sample(s) across ${summary.evaluatedTestCases} test case(s)` + (summary.failedSamples > 0 ? ` — ${summary.failedSamples} failed` : "")
        : testCase
            ? `${testCase.sampleCount} sample(s)` + (testCase.failedCount > 0 ? ` — ${testCase.failedCount} failed` : "")
            : "";

    return (
        <div>
            {!hasAny && (
                <div className="flex items-center gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{ragMetricWarnings.join(" ") || "RAG quality metrics are not available for this result."}</span>
                </div>
            )}
            {hasAny && (
                <Card>
                    <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
                    <CardContent>
                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                            {faithfulness !== null && (
                                <div className="text-center">
                                    <div className="text-3xl font-bold text-chart-metric-4">{formatValue(faithfulness)}</div>
                                    <div className="text-sm text-muted-foreground">Faithfulness</div>
                                    <Progress value={toProgressValue(faithfulness)} className="mt-2 h-2" />
                                </div>
                            )}
                            {contextUtilization !== null && (
                                <div className="text-center">
                                    <div className="text-3xl font-bold text-chart-metric-3">{formatValue(contextUtilization)}</div>
                                    <div className="text-sm text-muted-foreground">Context Utilization</div>
                                    <Progress value={toProgressValue(contextUtilization)} className="mt-2 h-2" />
                                </div>
                            )}
                        </div>
                        {samples && <div className="mt-4 text-center text-xs text-muted-foreground">{samples}</div>}
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
