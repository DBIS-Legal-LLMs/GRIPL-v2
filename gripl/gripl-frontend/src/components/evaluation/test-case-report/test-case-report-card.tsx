"use client"

import type {TestCaseReport} from "@/models/dto/ReportData"
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card"
import {Badge} from "@/components/ui/badge"
import {Separator} from "@/components/ui/separator"
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from "@/components/ui/collapsible"
import {useState} from "react"
import {CheckCircle2, ChevronDown, ChevronRight, XCircle, AlertTriangle} from "lucide-react"
import TestCaseReportCardPreview from "@/components/evaluation/test-case-report/test-case-report-card-preview";
import TestCaseReportCardReasoning from "@/components/evaluation/test-case-report/test-case-report-card-reasoning";
import TestCaseReportCardOverview from "@/components/evaluation/test-case-report/test-case-report-card-overview";
import TestCaseReportCardComparison from "@/components/evaluation/test-case-report/test-case-report-card-comparison";
import RagMetricsCard, {isRagMetricsWarning} from "@/components/evaluation/rag-metrics-card";
import RagPromptContextCard from "@/components/evaluation/rag-prompt-context-card";

interface TestCaseReportCardProps {
    report: TestCaseReport
}

export default function TestCaseReportCard({ report }: TestCaseReportCardProps) {
    const [isOpen, setIsOpen] = useState<boolean>(false)

    const totalExpected = report.expectedNamesWithIds.length
    const totalActual = report.actualNamesWithIds.length
    const correctCount = report.correctActivityIds?.length || 0
    const falsePositiveCount = report.falsePositiveIds?.length || 0
    const amountOfRetries = report.amountOfRetries

    return (
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
            <Card>
                <CollapsibleTrigger className="w-full">
                    <CardHeader className="w-full flex flex-row items-center justify-between p-4 hover:bg-muted/30">
                        <div className="flex items-center gap-3">
                            {report.isSuccessful ? (
                                <CheckCircle2 className="h-5 w-5 text-success" />
                            ) : (
                                <XCircle className="h-5 w-5 text-destructive" />
                            )}
                            <div className="text-left">
                                <div className="flex items-center gap-2">
                                    <CardTitle className="text-lg font-semibold">{report.testCaseName} ({report.testCaseId})</CardTitle>
                                    {report.warnings && report.warnings.length > 0 && (
                                        <span className="flex items-center gap-1 text-amber-500" title={report.warnings.join("\n")}>
                                            <AlertTriangle className="h-4 w-4 shrink-0" />
                                            <span className="text-xs font-medium">{report.warnings.length} warning{report.warnings.length > 1 ? "s" : ""}</span>
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-muted-foreground mt-1">{correctCount}/{totalExpected} correct, {falsePositiveCount} false positives {amountOfRetries !== undefined && amountOfRetries !== null ? `, retried ${amountOfRetries} times` : null}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-3">
                            <Badge className={report.isSuccessful ? "bg-success" : "bg-destructive"}>
                                {report.isSuccessful ? "Passed" : "Failed"}
                            </Badge>
                            {isOpen ? (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                        </div>
                    </CardHeader>
                </CollapsibleTrigger>

                <CollapsibleContent>
                    <CardContent className="p-4 pt-0 space-y-6">
                        {report.warnings && report.warnings.length > 0 && (
                            <div className="flex flex-col gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                                {report.warnings.map((warning, idx) => (
                                    <span key={idx} className="flex items-start gap-2">
                                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                        <span>{warning}</span>
                                    </span>
                                ))}
                            </div>
                        )}
                        <TestCaseReportCardOverview totalExpected={totalExpected} totalActual={totalActual} correctCount={correctCount} />
                        <Separator />
                        <TestCaseReportCardComparison report={report} />
                        <TestCaseReportCardPreview report={report} />
                        {/* The backend sends ragMetrics as null when the Ragas scoring failed;
                            the warning about it must still be shown on the RAG metrics block. */}
                        {(report.ragMetrics || (report.warnings ?? []).some(isRagMetricsWarning)) && (
                            <>
                                <Separator />
                                <RagMetricsCard testCase={report.ragMetrics} warnings={report.warnings} />
                            </>
                        )}
                        {report.ragPromptContext && report.ragPromptContext.length > 0 && (
                            <>
                                <Separator />
                                <RagPromptContextCard contexts={report.ragPromptContext} />
                            </>
                        )}
                        <Separator />
                        <TestCaseReportCardReasoning report={report} />
                    </CardContent>
                </CollapsibleContent>
            </Card>
        </Collapsible>
    )
}
