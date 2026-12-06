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
        {/* No fixed height: the row grows with multi-line descriptions and the actions button stretches along */}
        <div className="w-full flex flex-row items-stretch gap-2">
            <CollapsibleTrigger className="w-full text-left">
                <Card className="w-full h-full transition-colors hover:bg-muted/50">
                    <CardHeader className="h-full flex-row items-center justify-between gap-4 space-y-0 py-4">
                        <div className="flex flex-col space-y-1.5 min-w-0">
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
                    </CardHeader>
                </Card>
            </CollapsibleTrigger>
            <DatasetActionsMenu dataset={dataset} testCaseCount={evaluationMetadata.length}/>
        </div>
        <CollapsibleContent>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4 pt-4 pb-1">
                {evaluationMetadata.slice().sort((a, b) => a.id - b.id).map(meta =>
                    <TestCaseCard metadata={meta} key={meta.id}/>
                )}
            </div>
        </CollapsibleContent>
    </Collapsible>
}