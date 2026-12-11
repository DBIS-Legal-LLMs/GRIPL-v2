import { Brain } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TestCaseReport } from "@/models/dto/ReportData";

type PromptTestCaseReport = {
    promptLabel: string;
    report: TestCaseReport;
};

interface TestCaseReportCardReasoningProps {
    reports: PromptTestCaseReport[];
}

function extractDisplayName(value: string): string {
    return value.replace(/\s*\([^)]+\)\s*$/, "").trim();
}

export default function TestCaseReportCardReasoning({ reports }: TestCaseReportCardReasoningProps) {
    const resultValues = [...new Set(reports.flatMap(({ report }) => report.result.map((result) => result.value)))];

    if (resultValues.length === 0) return null;

    return (
        <div>
            <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <Brain className="h-4 w-4" />
                AI Model Reasoning
            </h3>
            <div className="overflow-x-auto rounded-lg border">
                <table className="w-full table-fixed">
                    <colgroup>
                        <col className="w-[20%]" />
                        {reports.map(({ promptLabel }) => <col key={promptLabel} style={{ width: `${80 / reports.length}%` }} />)}
                    </colgroup>
                    <thead>
                        <tr className="bg-muted">
                            <th className="text-left text-sm font-semibold p-2">Activity / Classification</th>
                            {reports.map(({ promptLabel }) => (
                                <th key={promptLabel} className="p-2 text-left text-sm font-semibold">
                                    Reasoning <span className="ml-1 text-xs font-normal text-muted-foreground">({promptLabel})</span>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {resultValues.map((value) => {
                            const firstReport = reports.find(({ report }) => report.result.some((result) => result.value === value))?.report;
                            const matchedName = firstReport?.actualNamesWithIds.find((nameWithId) => nameWithId.includes(value)) ?? value;
                            const isFalsePositive = reports.some(({ report }) => report.falsePositiveIds?.includes(value));

                            return (
                                <tr key={value} className={`border-t ${isFalsePositive ? "bg-destructive/30" : ""}`}>
                                    <td className="p-2 align-top text-sm font-medium">{extractDisplayName(matchedName)}</td>
                                    {reports.map(({ promptLabel, report }) => {
                                        const result = report.result.find((entry) => entry.value === value);
                                        return (
                                            <td key={promptLabel} className="p-2 text-sm align-top">
                                                {result?.classification?.length ? (
                                                    <div className="mb-1 flex flex-wrap gap-1">
                                                        {result.classification.map((classification) => (
                                                            <Badge key={classification} variant="outline" className="text-[10px]">{classification}</Badge>
                                                        ))}
                                                    </div>
                                                ) : null}
                                                {result?.explanation ?? result?.reason ?? "No reasoning provided"}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
