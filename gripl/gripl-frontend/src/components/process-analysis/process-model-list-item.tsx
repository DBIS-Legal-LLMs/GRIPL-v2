"use client"

import Link from "next/link"
import {Card, CardHeader, CardTitle} from "@/components/ui/card"
import {Button} from "@/components/ui/button"
import {Spinner} from "@/components/ui/spinner"
import {Badge} from "@/components/ui/badge"
import {AlertTriangle, CheckCircle2, Download, Trash2, XCircle} from "lucide-react"
import {ProcessModelListItem as ProcessModelListItemDto} from "@/models/dto/ProcessModel"

interface ProcessModelListItemProps {
    model: ProcessModelListItemDto
    selected: boolean
    onSelectChange: (id: number, selected: boolean) => void
    onDelete: (id: number) => void
    onDownload: (id: number) => void
    showPromptMetadata: boolean
}

export default function ProcessModelListItem({model, selected, onSelectChange, onDelete, onDownload, showPromptMetadata}: ProcessModelListItemProps) {

    function renderStatus() {
        switch (model.status) {
            case "QUEUED":
                return <span className="text-xs text-muted-foreground">Queued</span>
            case "RUNNING":
                return <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Spinner size="small" className="h-3.5 w-3.5"/> Analyzing...
                </span>
            case "DONE":
                return <span className="flex items-center gap-2">
                    {model.analysisOutdated && <Badge
                        variant="outline"
                        className="gap-1 border-amber-500 text-amber-600 dark:text-amber-400"
                        title="The model was changed after this analysis — re-run it to update the results"
                    >
                        <AlertTriangle className="h-3 w-3"/> Outdated
                    </Badge>}
                    <span className="flex items-center gap-1.5 text-xs text-emerald-600">
                        <CheckCircle2 className="h-4 w-4"/>
                        {model.criticalElementCount ?? 0}/{model.totalElements ?? 0} Elements critical
                    </span>
                </span>
            case "ERROR":
                return <span className="flex flex-col gap-1 text-xs text-destructive">
                    <span className="flex items-center gap-1.5">
                        <XCircle className="h-4 w-4"/> Analysis failed
                    </span>
                    {model.errorMessage && (
                        <span className="text-destructive/80 pl-5">{model.errorMessage}</span>
                    )}
                </span>
            default:
                return <span className="text-xs text-muted-foreground">Not analyzed</span>
        }
    }

    return <div className="w-full flex flex-row items-center gap-2 mb-3">
        <input
            type="checkbox"
            className="h-4 w-4 shrink-0"
            checked={selected}
            onChange={(e) => onSelectChange(model.id, e.target.checked)}
            disabled={model.status === "QUEUED" || model.status === "RUNNING"}
        />
        <Link href={`/process-analysis/${model.id}`} className="flex-1 min-w-0">
            <Card className="hover:bg-muted/50 transition-colors">
                <CardHeader className="flex-row justify-between items-center gap-4">
                    <div className="min-w-0">
                        <CardTitle className="text-base font-medium truncate">{model.name}</CardTitle>
                        {showPromptMetadata && model.status === "DONE" && model.promptMetadata && (
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                                Prompt: {model.promptMetadata.promptName} V{model.promptMetadata.versionNumber}
                            </p>
                        )}
                    </div>
                    {renderStatus()}
                </CardHeader>
            </Card>
        </Link>
        <Button
            variant="outline"
            size="icon"
            title="Download report"
            disabled={model.status !== "DONE"}
            onClick={() => onDownload(model.id)}
        >
            <Download className="h-4 w-4"/>
        </Button>
        <Button
            variant="outline"
            size="icon"
            title="Delete"
            disabled={model.status === "RUNNING"}
            onClick={() => onDelete(model.id)}
        >
            <Trash2 className="h-4 w-4"/>
        </Button>
    </div>
}
