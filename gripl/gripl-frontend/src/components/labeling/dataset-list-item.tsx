"use client"

import {useState} from "react";
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from "@/components/ui/collapsible";
import {Card, CardContent, CardHeader, CardTitle} from "@/components/ui/card";
import {ChevronDown} from "lucide-react";
import {EvaluationDataMeta} from "@/models/dto/EvaluationData";
import TestCaseCard from "@/components/labeling/test-case-card";
import DatasetDescription from "@/components/labeling/dataset-description";
import DatasetActionsMenu from "@/components/labeling/dataset-actions-menu";
import AddTestCaseCard from "@/components/labeling/add-test-case-card";
import CreateTestCaseDialog from "@/components/labeling/create-test-case-dialog";
import {useBulkBpmnUpload} from "@/hooks/use-bulk-bpmn-upload";
import {Dataset} from "@/models/dto/Dataset";

interface DatasetListItemProps {
    dataset: Dataset;
    datasets: Dataset[];
    evaluationMetadata: EvaluationDataMeta[];
}

export default function DatasetListItem({ dataset, datasets, evaluationMetadata }: DatasetListItemProps) {
    const [isOpen, setIsOpen] = useState<boolean>(false);
    // The create dialog's state lives here so both the actions menu and the
    // "add test case" tile in the expanded grid can open it.
    const [createOpen, setCreateOpen] = useState(false);
    // One upload instance shared by the actions menu and the add-test-case
    // tile, so both show the same progress.
    const upload = useBulkBpmnUpload(dataset);

    return <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <Card className="w-full">
            <CardHeader className="flex-row items-center gap-1 space-y-0 p-3">
                {/* The clickable area covers title, description and chevron; the
                    actions menu sits next to it — inside the card, but outside the
                    trigger so clicking it doesn't toggle the collapsible. */}
                <CollapsibleTrigger className="flex min-w-0 flex-1 items-center gap-4 rounded-lg px-3 py-2 text-left transition-colors hover:bg-muted/50">
                    <div className="flex min-w-0 flex-1 flex-col space-y-1.5">
                        <CardTitle className="flex items-baseline gap-2 min-w-0 leading-snug">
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
                <DatasetActionsMenu
                    dataset={dataset}
                    testCaseCount={evaluationMetadata.length}
                    onCreateTestCase={() => setCreateOpen(true)}
                    upload={upload}
                />
            </CardHeader>
            <CollapsibleContent>
                {/* The test cases live INSIDE the dataset card: one big box that
                    visually contains its test cases instead of loose tiles below. */}
                <CardContent className="rounded-b-xl border-t bg-muted/30 p-5">
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                        {evaluationMetadata.slice().sort((a, b) => a.id - b.id).map(meta =>
                            <TestCaseCard metadata={meta} datasets={datasets} key={meta.id}/>
                        )}
                        <AddTestCaseCard
                            onClick={() => setCreateOpen(true)}
                            onFilesDropped={upload.uploadFiles}
                            isUploading={upload.isUploading}
                            progress={upload.progress}
                        />
                    </div>
                </CardContent>
            </CollapsibleContent>
        </Card>
        <CreateTestCaseDialog dataset={dataset} open={createOpen} onOpenChange={setCreateOpen}/>
    </Collapsible>
}