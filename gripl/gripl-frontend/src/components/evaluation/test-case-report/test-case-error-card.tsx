import {EvaluationReportError} from "@/models/dto/ReportData";
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
import {Copy, CheckCircle2} from "lucide-react";
import {useState, useCallback} from "react";

interface TestCaseErrorCardProps {
    error: EvaluationReportError
}

export default function TestCaseErrorCard({ error }: TestCaseErrorCardProps) {
    const [copied, setCopied] = useState(false);

    const handleCopyCode = useCallback(async () => {
        if (error.code) {
            await navigator.clipboard.writeText(error.code);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    }, [error.code]);

    return <Card>
        <CardHeader>
            <CardTitle className="text-xl font-bold text-destructive">⚠️ Error in Test Case {error.testCaseName ?? error.testCaseId}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
            <p>{error.errorMessage}</p>
            {error.code && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>Code: <code className="bg-muted px-1.5 py-0.5 rounded font-mono">{error.code}</code></span>
                    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={handleCopyCode}>
                        {copied ? <><CheckCircle2 className="h-3 w-3 mr-1"/> Copied</> : <><Copy className="h-3 w-3 mr-1"/> Copy</>}
                    </Button>
                </div>
            )}
        </CardContent>
    </Card>
}