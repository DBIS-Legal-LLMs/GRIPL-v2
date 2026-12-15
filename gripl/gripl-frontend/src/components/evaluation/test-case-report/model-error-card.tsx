"use client"

import {EvaluationReportModelError} from "@/models/dto/ReportData";
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Copy, CheckCircle2, AlertTriangle} from "lucide-react";
import {useState, useCallback} from "react";

interface ModelErrorCardProps {
    modelError: EvaluationReportModelError & { modelLabel: string }
}

export default function ModelErrorCard({ modelError }: ModelErrorCardProps) {
    const [copied, setCopied] = useState(false);

    const handleCopyRequestId = useCallback(async () => {
        if (modelError.requestId) {
            await navigator.clipboard.writeText(modelError.requestId);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    }, [modelError.requestId]);

    return <Card className="border-destructive/50 bg-destructive/5">
        <CardHeader>
            <CardTitle className="text-lg font-bold text-destructive flex items-center gap-2">
                <AlertTriangle className="h-5 w-5" />
                All test cases failed for {modelError.modelLabel}
            </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
            <p>{modelError.errorMessage}</p>
            <p className="text-sm text-muted-foreground">
                {modelError.failedTestCases} of {modelError.totalTestCases} test cases failed.
            </p>
            {modelError.code && (
                <div className="text-sm text-muted-foreground">
                    Code: <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{modelError.code}</code>
                </div>
            )}
            {modelError.requestId && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Reference: <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{modelError.requestId}</code></span>
                    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={handleCopyRequestId}>
                        {copied ? <><CheckCircle2 className="h-3 w-3 mr-1"/> Copied</> : <><Copy className="h-3 w-3 mr-1"/> Copy</>}
                    </Button>
                </div>
            )}
        </CardContent>
    </Card>
}
