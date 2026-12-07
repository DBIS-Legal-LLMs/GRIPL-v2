"use client"

import {Card} from "@/components/ui/card";
import Link from "next/link";
import DeleteTestCaseButton from "@/components/labeling/delete-test-case-button";
import DuplicateTestcaseButton from "@/components/labeling/duplicate-testcase-button";
import {Dataset} from "@/models/dto/Dataset";
import DownloadTestCaseButton from "@/components/labeling/download-test-case-button";
import EditTestcaseButton from "@/components/labeling/edit-testcase-button";
import {EvaluationDataMeta} from "@/models/dto/EvaluationData";
import {Skeleton} from "@/components/ui/skeleton";
import useLoadPreviewImage from "@/hooks/use-load-preview-image";

interface TestCaseCardProps {
    metadata: EvaluationDataMeta;
    datasets: Dataset[];
}

export default function TestCaseCard({ metadata, datasets }: TestCaseCardProps) {

    const { previewImage, isLoading} = useLoadPreviewImage({
        testCaseId: metadata.id,
        imageClassName: "w-auto h-28",
    })

    const href = `/labeling/${metadata.id}`;

    // h-full: all tiles in a grid row get the same height, even with multi-line names
    return <div className="flex flex-row items-stretch h-full min-w-0">
        <Card className="flex-1 min-w-0 flex flex-col hover:bg-card/40">
            {/* Title and action buttons share one flex row, so a long title
                truncates next to the buttons instead of underneath them. */}
            <div className="flex items-start gap-2 p-4 pb-3">
                <Link href={href} className="block min-w-0 flex-1">
                    <h2 className="truncate text-lg font-bold" title={metadata.name || "Test Case"}>
                        {metadata.name || "Test Case"}
                    </h2>
                </Link>
                <div className="flex shrink-0 items-center gap-2">
                    <DuplicateTestcaseButton testcase={metadata} datasets={datasets}/>
                    <EditTestcaseButton testcase={metadata} />
                    <DownloadTestCaseButton testCaseId={metadata.id} testCaseName={metadata.name}/>
                    <DeleteTestCaseButton testCaseId={metadata.id} testCaseName={metadata.name}/>
                </div>
            </div>
            {/* The rest of the card stays clickable; hidden from keyboard and
                screen readers because the title link above covers navigation. */}
            <Link href={href} className="block flex-1 px-4 pb-4" tabIndex={-1} aria-hidden="true">
                <p className="text-xs text-muted-foreground mb-4 h-4">
                    {metadata.labelCount ?? 0} labeled
                    {(metadata.unclassifiedLabelCount ?? 0) > 0 && (
                        <span className="text-amber-600"> · {metadata.unclassifiedLabelCount} without class</span>
                    )}
                </p>
                { isLoading && !previewImage && <Skeleton className="h-28 w-full" /> }
                { previewImage }
            </Link>
        </Card>
    </div>
}