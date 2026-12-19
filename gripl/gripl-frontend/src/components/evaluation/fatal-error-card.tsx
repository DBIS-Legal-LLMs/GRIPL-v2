"use client"

import {EvaluationReportFatal} from "@/models/dto/ReportData";
import {Card, CardContent} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Copy, CheckCircle2, AlertOctagon} from "lucide-react";
import {useState, useCallback} from "react";

interface FatalErrorCardProps {
    fatal: EvaluationReportFatal
}

export default function FatalErrorCard({ fatal }: FatalErrorCardProps) {
    const [copied, setCopied] = useState(false);

    const handleCopyRequestId = useCallback(async () => {
        if (fatal.requestId) {
            await navigator.clipboard.writeText(fatal.requestId);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    }, [fatal.requestId]);

    return <Card className="border-destructive bg-destructive/10 mb-4">
        <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2 text-destructive">
                <AlertOctagon className="h-5 w-5 shrink-0" />
                <span className="text-lg font-bold">Evaluation Stopped</span>
            </div>
            <p>{fatal.errorMessage}</p>
            <div className="text-sm text-muted-foreground">
                Code: <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{fatal.code}</code>
            </div>
            {fatal.requestId && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Reference: <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{fatal.requestId}</code></span>
                    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={handleCopyRequestId}>
                        {copied ? <><CheckCircle2 className="h-3 w-3 mr-1"/> Copied</> : <><Copy className="h-3 w-3 mr-1"/> Copy</>}
                    </Button>
                </div>
            )}
        </CardContent>
    </Card>
}
