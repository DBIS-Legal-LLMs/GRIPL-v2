import {AnalysisResponse, getAnalysisElements} from "@/models/dto/AnalysisDto";
import {Brain, ChevronDown, ChevronRight, AlertTriangle, X} from "lucide-react";
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from "@/components/ui/collapsible";
import {useState} from "react";
import {Badge} from "@/components/ui/badge";
import {GdprCategory} from "@/models/GdprCategory";

const categoryBadgeClass: Record<GdprCategory, string> = {
    Collection: "bg-emerald-600 text-white border-transparent",
    Storage: "bg-blue-600 text-white border-transparent",
    Usage: "bg-amber-500 text-black border-transparent",
    Transferal: "bg-violet-600 text-white border-transparent",
    Modification: "bg-sky-600 text-white border-transparent",
    Deletion: "bg-red-600 text-white border-transparent",
    Access: "bg-teal-600 text-white border-transparent",
};

interface AnalysisResultCardProps {
    analysisResult: AnalysisResponse | null,
    selectedElementId?: string | null,
    /** The parent shows the analysis warnings itself — skip the internal banner. */
    hideWarnings?: boolean
}

// Turns a raw BPMN type name (e.g. "exclusiveGateway") into a readable label
// ("Exclusive Gateway"). Last-resort fallback when an element has neither a
// real name nor an LLM-generated contextual label.
export function humanizeType(type?: string): string {
    if (!type) return "Unnamed element"
    const spaced = type.replace(/([a-z])([A-Z])/g, "$1 $2")
    return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export default function AnalysisResultCard({ analysisResult, selectedElementId, hideWarnings = false }: AnalysisResultCardProps) {
    const [isOpen, setIsOpen] = useState<boolean>(true)
    // Dismissed warnings come back when a new analysis brings different ones.
    const [dismissedWarningsKey, setDismissedWarningsKey] = useState<string | null>(null)
    const analysisElements = getAnalysisElements(analysisResult)

    const hasCategories = analysisElements.some((element) => element.classification.length > 0);

    // Extract warnings from either analysis response type
    const warnings = (analysisResult && "warnings" in analysisResult) ? analysisResult.warnings : undefined;
    const warningsKey = warnings?.join("\n") ?? "";

    return analysisResult && (
        <>
            {warnings && warnings.length > 0 && !hideWarnings && dismissedWarningsKey !== warningsKey && (
                <div className="rounded-md bg-background mb-3">
                    <div className="flex items-start gap-2 rounded-md border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                            {warnings.map((warning, idx) => (
                                <span key={idx}>{warning}</span>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={() => setDismissedWarningsKey(warningsKey)}
                            className="shrink-0 rounded p-0.5 hover:bg-amber-500/20"
                            aria-label="Dismiss warnings"
                            title="Dismiss"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}
        <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <Card className="container">
            <CollapsibleTrigger className="w-full">
                <CardHeader className="w-full flex flex-row items-center justify-between hover:bg-muted/50">
                    <CardTitle className="flex items-center gap-2 mr-4">
                        <Brain className="h-4 w-4" />
                        AI Model Reasoning
                    </CardTitle>
                    {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    ) : (
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    )}
                </CardHeader>
            </CollapsibleTrigger>
            <CollapsibleContent>
                <CardContent className="max-h-[400px] overflow-y-auto">
                    <table className="w-full">
                        <thead>
                        <tr className="bg-muted">
                            <th className="text-left text-sm font-semibold p-2">Activity</th>
                            {hasCategories && <th className="text-left text-sm font-semibold p-2">Categories</th>}
                            <th className="text-left text-sm font-semibold p-2">Reasoning</th>
                        </tr>
                        </thead>
                        <tbody>
                        {analysisElements.map((element, index) => {
                            const isSelected = element.id === selectedElementId
                            return <tr key={index} className={`border-t ${isSelected ? "bg-destructive/50" : ""}`}>
                                <td className="font-medium text-sm mb-1 p-2 align-top">{element.name}</td>
                                {hasCategories && (
                                    <td className="p-2 align-top">
                                        <div className="flex flex-wrap gap-1">
                                            {element.classification.map(cat => (
                                                <Badge key={cat} variant="outline" className={`text-xs ${categoryBadgeClass[cat]}`}>
                                                    {cat}
                                                </Badge>
                                            ))}
                                        </div>
                                    </td>
                                )}
                                <td className="text-sm p-2 align-top">{element.reason || "No reasoning provided"}</td>
                            </tr>
                        })}
                        </tbody>
                    </table>
                </CardContent>
            </CollapsibleContent>
        </Card>
    </Collapsible>
        </>
    )
}