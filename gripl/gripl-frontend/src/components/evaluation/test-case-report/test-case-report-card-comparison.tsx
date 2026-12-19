import { ListChecks, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { TestCaseReport } from "@/models/dto/ReportData";
import { GdprCategory, toFrontendGdprCategory } from "@/models/GdprCategory";

type PromptTestCaseReport = {
    promptLabel: string;
    report: TestCaseReport;
};

interface TestCaseReportCardComparisonProps {
    reports: PromptTestCaseReport[];
}

function extractElementId(value: string): string {
    const match = value.match(/\(([^)]+)\)\s*$/);
    return match?.[1] ?? value;
}

function extractDisplayName(value: string): string {
    return value.replace(/\s*\([^)]+\)\s*$/, "").trim();
}

function extractClassifications(values: string[]): Record<string, string[]> {
    return values.reduce((result, value) => {
        const separator = value.indexOf(":");
        if (separator < 0) return result;
        const id = value.slice(0, separator);
        const classification = value.slice(separator + 1);
        if (classification) result[id] = [...new Set([...(result[id] ?? []), classification])];
        return result;
    }, {} as Record<string, string[]>);
}

const categoryBadgeClass: Record<GdprCategory, string> = {
    Collection: "bg-emerald-600 text-white border-transparent",
    Storage: "bg-blue-600 text-white border-transparent",
    Usage: "bg-amber-500 text-black border-transparent",
    Transferal: "bg-violet-600 text-white border-transparent",
    Modification: "bg-sky-600 text-white border-transparent",
    Deletion: "bg-red-600 text-white border-transparent",
    Access: "bg-teal-600 text-white border-transparent",
};

function ClassificationBadges({ classifications }: { classifications: string[] }) {
    return classifications.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-1">
            {classifications.map((classification) => (
                (() => {
                    const category = toFrontendGdprCategory(classification.trim());
                    return (
                        <Badge
                            key={classification}
                            variant="outline"
                            className={`text-[10px] ${category ? categoryBadgeClass[category] : ""}`}
                        >
                            {classification}
                        </Badge>
                    );
                })()
            ))}
        </div>
    ) : null;
}

export default function TestCaseReportCardComparison({ reports }: TestCaseReportCardComparisonProps) {
    const primaryReport = reports[0].report;
    const expectedClassifications = extractClassifications([
        ...primaryReport.correctActivityIds,
        ...primaryReport.falseNegativeIds,
    ]);

    return (
        <div className={`grid grid-cols-1 gap-6 ${reports.length === 1 ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
            <div>
                <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Target className="h-4 w-4" /> Expected Activity-Classifications
                </h3>
                <Card className="p-3">
                    <div className="space-y-1">
                        {primaryReport.expectedNamesWithIds.map((item, index) => {
                            const id = extractElementId(item);
                            const isCorrect = primaryReport.correctActivityIds?.some((value) => value === id || value.startsWith(`${id}:`));
                            return (
                                <div key={index} className={`text-sm ${isCorrect ? "text-chart-success" : "text-warning"}`}>
                                    <div>• {extractDisplayName(item)}</div>
                                    <ClassificationBadges classifications={expectedClassifications[id] ?? []} />
                                </div>
                            );
                        })}
                    </div>
                </Card>
            </div>

            {reports.map(({ promptLabel, report }) => {
                const actualClassifications = report.result.reduce((result, value) => {
                    if (value.classification?.length) result[value.value] = value.classification;
                    return result;
                }, {} as Record<string, string[]>);

                return (
                    <div key={promptLabel}>
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                            <ListChecks className="h-4 w-4" /> Predicted Activity-Classifications
                            <span className="text-xs font-normal text-muted-foreground">({promptLabel})</span>
                        </h3>
                        <Card className="p-3">
                            <div className="space-y-1">
                                {report.actualNamesWithIds.map((item, index) => {
                                    const id = extractElementId(item);
                                    const isCorrect = report.correctActivityIds?.some((value) => value === id || value.startsWith(`${id}:`));
                                    return (
                                        <div key={index} className={`text-sm ${isCorrect ? "text-chart-success" : "text-destructive"}`}>
                                            <div>• {extractDisplayName(item)}</div>
                                            <ClassificationBadges classifications={actualClassifications[id] ?? []} />
                                        </div>
                                    );
                                })}
                            </div>
                        </Card>
                    </div>
                );
            })}
        </div>
    );
}
