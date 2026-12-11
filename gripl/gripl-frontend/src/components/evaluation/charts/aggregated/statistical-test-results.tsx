"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { BootstrapConfusionCount, StatisticalTestResult } from "@/lib/statistical-test-utils";
import { Fragment } from "react";
import ChartMenu from "@/components/evaluation/charts/common/chart-menu";
import { createLatexTable, downloadLatexTable, escapeLatex, formatLatexMathNumber, formatLatexNumber } from "@/lib/latex-export";

interface StatisticalTestResultsProps {
    results: StatisticalTestResult[];
    alpha: number;
    promptLabels: string[];
    bootstrapData: BootstrapConfusionCount[];
}

function format(value: number | null, digits = 3): string {
    return value === null || !Number.isFinite(value) ? "-" : value.toFixed(digits);
}

function formatMeanStandardDeviation(mean: number | null, standardDeviation: number | null): string {
    if (mean === null || standardDeviation === null) return "-";
    return `${format(mean)} ± ${format(standardDeviation)}`;
}

function formatLatexMeanStandardDeviation(mean: number | null, standardDeviation: number | null): string {
    if (mean === null || standardDeviation === null) return formatLatexMathNumber(undefined);
    return `$${formatLatexNumber(mean)} \\pm ${formatLatexNumber(standardDeviation)}$`;
}

function escapeCsv(value: string | number): string {
    const text = String(value);
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function renderEffectSizeLabel(label: string) {
    if (label === "Cohen's d_z") {
        return <>Cohen&apos;s d<sub>z</sub></>;
    }
    if (label === "Hedges g_z") {
        return <>Hedges&apos; g<sub>z</sub></>;
    }
    return <>Effect Size (d<sub>z</sub> / g<sub>z</sub>)</>;
}

export default function StatisticalTestResults({ results, alpha, promptLabels, bootstrapData }: StatisticalTestResultsProps) {
    const modelLabels = [...new Set(results.map((result) => result.modelLabel))];
    const effectSizeLabels = [...new Set(results.map((result) => result.effectSizeLabel).filter((label): label is NonNullable<typeof label> => label !== null))];
    const effectSizeLabel = effectSizeLabels[0] ?? "Cohen's d_z";
    const effectSizeHeader = effectSizeLabel === "Hedges g_z" ? "$g_z$" : "$d_z$";

    const handleDownloadLatex = () => {
        const labels = [promptLabels[0] ?? "Prompt A", promptLabels[1] ?? "Prompt B"];
        const promptCaption = `Macro-averaged metrics; Prompt A: ${labels[0]}; Prompt B: ${labels[1]}`;
        const degreesOfFreedom = modelLabels.map((modelLabel) => {
            const modelResult = results.find((result) => result.modelLabel === modelLabel);
            return `${modelLabel}: df=${modelResult?.df ?? "-"}`;
        }).join("; ");
        const pairedTestCaption = `Paired test statistics (${degreesOfFreedom}; alpha=${alpha})`;
        const descriptiveRows = modelLabels.flatMap((modelLabel) => results
            .filter((result) => result.modelLabel === modelLabel)
            .map((result) => [
                escapeLatex(result.modelLabel),
                escapeLatex(result.metric),
                escapeLatex(result.shapiroResult),
                formatLatexMeanStandardDeviation(result.promptA, result.promptAStandardDeviation),
                formatLatexMeanStandardDeviation(result.promptB, result.promptBStandardDeviation),
                formatLatexMeanStandardDeviation(result.difference, result.differenceStandardDeviation),
            ].join(" & ")));
        const pairedTestRows = modelLabels.flatMap((modelLabel) => results
            .filter((result) => result.modelLabel === modelLabel)
            .map((result) => [
                escapeLatex(result.modelLabel),
                escapeLatex(result.metric),
                formatLatexMathNumber(result.difference),
                result.confidenceInterval
                    ? `$[${formatLatexMathNumber(result.confidenceInterval[0]).slice(1, -1)}, ${formatLatexMathNumber(result.confidenceInterval[1]).slice(1, -1)}]$`
                    : formatLatexMathNumber(undefined),
                formatLatexMathNumber(result.tValue),
                formatLatexMathNumber(result.pValue),
            ].join(" & ")));
        const effectSizeRows = modelLabels.flatMap((modelLabel) => results
            .filter((result) => result.modelLabel === modelLabel)
            .map((result) => [
                escapeLatex(result.modelLabel),
                escapeLatex(result.metric),
                result.effectSizeConfidenceInterval
                    ? `$[${formatLatexMathNumber(result.effectSizeConfidenceInterval[0]).slice(1, -1)}, ${formatLatexMathNumber(result.effectSizeConfidenceInterval[1]).slice(1, -1)}]$`
                    : formatLatexMathNumber(undefined),
                formatLatexMathNumber(result.effectSize),
            ].join(" & ")));

        const tables = [
            createLatexTable(
                `Descriptive and assumption statistics (${promptCaption})`,
                "tab:statistical-descriptive",
                `
        >{\\hsize=1.25\\hsize\\raggedright\\arraybackslash}X
        >{\\hsize=0.8\\hsize\\raggedright\\arraybackslash}X
        >{\\hsize=1.55\\hsize\\centering\\arraybackslash}X
        *{3}{>{\\hsize=0.8\\hsize\\centering\\arraybackslash}X}
    `,
            "Model & Metric & Shapiro-Wilk & A (Mean $\\pm$ SD) & B (Mean $\\pm$ SD) & Difference (Mean $\\pm$ SD)",
                descriptiveRows,
            ),
            createLatexTable(
                pairedTestCaption,
                "tab:statistical-test-statistics",
                `
        >{\\hsize=1.25\\hsize\\raggedright\\arraybackslash}X
        >{\\hsize=1.0\\hsize\\raggedright\\arraybackslash}X
        >{\\hsize=0.75\\hsize\\centering\\arraybackslash}X
        >{\\hsize=1.5\\hsize\\centering\\arraybackslash}X
        >{\\hsize=0.75\\hsize\\centering\\arraybackslash}X
        >{\\hsize=0.75\\hsize\\centering\\arraybackslash}X
    `,
            "Model & Metric & $\\overline{d}$ & $95\\%\\,\\mbox{-}CI$ & $t$ & $p$",
                pairedTestRows,
            ),
            createLatexTable(
                "Effect size results",
                "tab:statistical-effect-significance",
                `llcc`,
                `Model & Metric & $95\\%\\,\\mbox{-}CI$ (effect) & ${effectSizeHeader}`,
                effectSizeRows,
                "bottom",
                "natural",
            ),
        ];
        downloadLatexTable(tables.join("\n"), "statistical-test-results.tex");
    };

    const handleDownloadDifferences = () => {
        const promptA = promptLabels[0] ?? "Prompt A";
        const promptB = promptLabels[1] ?? "Prompt B";
        const header = [
            "model",
            "metric",
            "observation_unit",
            "observation_id",
            "prompt_a_label",
            "prompt_a",
            "prompt_b_label",
            "prompt_b",
            "difference",
        ];
        const rows = results.flatMap((result) => result.observations.map((observation) => [
            result.modelLabel,
            result.metric,
            "test_case",
            observation.observationId,
            promptA,
            observation.promptA,
            promptB,
            observation.promptB,
            observation.difference,
        ]));
        const csv = [header, ...rows]
            .map((row) => row.map(escapeCsv).join(","))
            .join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "statistical-test-paired-differences.csv";
        link.click();
        URL.revokeObjectURL(url);
    };

    const handleDownloadBootstrapData = () => {
        const header = ["model", "run", "test_case", "prompt", "tp", "fp", "fn"];
        const rows = bootstrapData.map((row) => [
            row.model,
            row.run,
            row.testCase,
            row.prompt,
            row.tp,
            row.fp,
            row.fn,
        ]);
        const csv = [header, ...rows]
            .map((row) => row.map(escapeCsv).join(","))
            .join("\r\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "raw-confusion-counts.csv";
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex items-start justify-between">
                    <div>
                        <CardTitle>Statistical Test Results</CardTitle>
                        <CardDescription>Macro-averaged metrics with two-sided paired t-tests.</CardDescription>
                        <p className="text-sm text-muted-foreground">&alpha;={alpha}</p>
                    </div>
                    <ChartMenu
                        onDownloadLatex={handleDownloadLatex}
                        onDownloadCsv={handleDownloadDifferences}
                        onDownloadBootstrapCsv={handleDownloadBootstrapData}
                    />
                </div>
            </CardHeader>
            <CardContent>
                {results.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No paired test cases are available for statistical testing.</p>
                ) : (
                    <div className="w-full overflow-x-auto">
                        <table className="w-full border-collapse text-sm">
                            <thead>
                                <tr className="border-b-2 border-gray-300">
                                    <th className="whitespace-nowrap px-3 py-3 text-left font-semibold">Model</th>
                                    <th className="whitespace-nowrap px-3 py-3 text-left font-semibold">Metric</th>
                                                <th className="min-w-48 whitespace-nowrap px-3 py-3 text-left font-semibold">Shapiro-Wilk Result</th>
                                    {[promptLabels[0] ?? "Prompt A", promptLabels[1] ?? "Prompt B"].map((label) => (
                                        <th key={label} className="max-w-36 px-3 py-3 text-left font-semibold">
                                            <span className="block truncate" title={`${label} (Mean ± SD)`}>{label} (Mean ± SD)</span>
                                        </th>
                                    ))}
                                    {["Difference (Mean ± SD)", "95%-CI", "t-Value", "p-Value", "Effect 95%-CI", effectSizeLabel].map((header) => (
                                            <th key={header} className="whitespace-nowrap px-3 py-3 text-left font-semibold">
                                                {header === effectSizeLabel ? renderEffectSizeLabel(header) : header}
                                            </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {modelLabels.map((modelLabel) => {
                                    const modelResults = results.filter((result) => result.modelLabel === modelLabel);
                                    const first = modelResults[0];
                                    const modelWarning = modelResults.find((result) => result.warningScope === "model")?.warning;
                                    return (
                                        <Fragment key={modelLabel}>
                                            {modelResults.map((result, index) => (
                                                <tr
                                                    key={`${result.modelLabel}-${result.metric}`}
                                                    title={result.warningScope === "metric" ? result.warning : undefined}
                                                    className={`border-b border-gray-200 align-top ${result.warningScope === "metric" ? "bg-amber-100/70 hover:bg-amber-100/90" : "hover:bg-gray-50"}`}
                                                >
                                                    {index === 0 && (
                                                        <td
                                                            rowSpan={modelResults.length}
                                                            title={modelWarning}
                                                            className={`px-3 py-2 font-medium align-top ${modelWarning ? "bg-amber-100/70 hover:bg-amber-100/90" : "hover:bg-gray-50"}`}
                                                        >
                                                            <div>{modelLabel}</div>
                                                            <div className="mt-1 flex gap-3 text-xs font-normal text-muted-foreground">
                                                                <span>n={first.n} test cases</span>
                                                                <span>df={first.df ?? "-"}</span>
                                                            </div>
                                                        </td>
                                                    )}
                                                    <td className="whitespace-nowrap px-3 py-2">{result.metric}</td>
                                                    <td className="min-w-48 px-3 py-2">{result.shapiroResult}</td>
                                                    <td className="px-3 py-2 font-mono">{formatMeanStandardDeviation(result.promptA, result.promptAStandardDeviation)}</td>
                                                    <td className="px-3 py-2 font-mono">{formatMeanStandardDeviation(result.promptB, result.promptBStandardDeviation)}</td>
                                                    <td className="px-3 py-2 font-mono">{formatMeanStandardDeviation(result.difference, result.differenceStandardDeviation)}</td>
                                                    <td className="whitespace-nowrap px-3 py-2 font-mono">{result.confidenceInterval ? `[${format(result.confidenceInterval[0])}, ${format(result.confidenceInterval[1])}]` : "-"}</td>
                                                    <td className="px-3 py-2 font-mono">{format(result.tValue)}</td>
                                                    <td className="px-3 py-2 font-mono">{format(result.pValue)}</td>
                                                    <td className="whitespace-nowrap px-3 py-2 font-mono">{result.effectSizeConfidenceInterval ? `[${format(result.effectSizeConfidenceInterval[0])}, ${format(result.effectSizeConfidenceInterval[1])}]` : "-"}</td>
                                                    <td className="whitespace-nowrap px-3 py-2 font-mono">{result.effectSize === null || result.effectSizeLabel === null ? "-" : `${format(result.effectSize)}`}</td>
                                                </tr>
                                            ))}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}