"use client"

import {useState} from "react";
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from "@/components/ui/collapsible";
import {Card, CardHeader, CardTitle} from "@/components/ui/card";
import {ChevronDown} from "lucide-react";
import {EvaluationDataMeta} from "@/models/dto/EvaluationData";
import TestCaseCard from "@/components/labeling/test-case-card";
import DatasetDescription from "@/components/labeling/dataset-description";
import DatasetActionsMenu from "@/components/labeling/dataset-actions-menu";
import {Dataset} from "@/models/dto/Dataset";

interface DatasetListItemProps {
    dataset: Dataset;
    evaluationMetadata: EvaluationDataMeta[];
}

export default function DatasetListItem({ dataset, evaluationMetadata }: DatasetListItemProps) {
    const [isOpen, setIsOpen] = useState<boolean>(false);

    return <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <Card className="w-full transition-colors hover:bg-muted/50">
            <CardHeader className="flex-row items-center gap-2 space-y-0 py-4">
                {/* The clickable area covers title, description and chevron; the
                    actions menu sits next to it — inside the card, but outside the
                    trigger so clicking it doesn't toggle the collapsible. */}
                <CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-4 text-left">
                    <div className="flex min-w-0 flex-1 flex-col space-y-1.5">
                        <CardTitle className="flex items-baseline gap-2 min-w-0">
                            <span className="truncate">{dataset.name}</span>
                            <span className="whitespace-nowrap text-sm font-normal text-muted-foreground">
                                · {evaluationMetadata.length} test case{evaluationMetadata.length === 1 ? "" : "s"}
                            </span>
                        </CardTitle>
                        { dataset.description && <DatasetDescription description={dataset.description} /> }
                    </div>
                    <ChevronDown
                        className={`shrink-0 text-muted-foreground transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                    />
                </CollapsibleTrigger>
                <DatasetActionsMenu dataset={dataset} testCaseCount={evaluationMetadata.length}/>
            </CardHeader>
        </Card>
        <CollapsibleContent>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 pt-4 pb-1">
                {evaluationMetadata.slice().sort((a, b) => a.id - b.id).map(meta =>
                    <TestCaseCard metadata={meta} key={meta.id}/>
                )}
            </div>
        </CollapsibleContent>
    </Collapsible>
}