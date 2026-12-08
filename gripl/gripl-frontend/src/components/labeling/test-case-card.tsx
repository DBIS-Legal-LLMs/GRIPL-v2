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

    const languageLabel =
        metadata.language === "de" ? "German" :
        metadata.language === "en" ? "English" :
        metadata.language == null ? "Detection pending" :
        "Undetermined";

    // h-full: all tiles in a grid row get the same height, even with multi-line names
    return <div className="flex flex-row items-stretch h-full min-w-0">
        <Card className="flex-1 min-w-0 relative hover:bg-card/40">
            <Link href={`/labeling/${metadata.id}`} className="block h-full">
                <div className="p-4">
                    <h2
                        className="mr-48 truncate text-lg font-bold"
                        title={metadata.name || "Test Case"}
                    >
                        {metadata.name || "Test Case"}
                    </h2>
                    <p className="text-xs text-muted-foreground mb-4 h-4">
                        {metadata.labelCount ?? 0} labeled
                        {(metadata.unclassifiedLabelCount ?? 0) > 0 && (
                            <span className="text-amber-600"> · {metadata.unclassifiedLabelCount} without class</span>
                        )}
                    </p>
                    <p className="text-xs text-muted-foreground mb-4">
                        Language: {languageLabel}
                        {metadata.language != null && (
                            <span>
                                {" "}({metadata.languageManuallySet ? "manual" : "automatic"})
                            </span>
                        )}
                    </p>
                    { isLoading && !previewImage && <Skeleton className="h-28 w-full" /> }
                    { previewImage }
                </div>
            </Link>
            <div className="absolute right-4 top-4 flex space-x-2">
                <DuplicateTestcaseButton testcase={metadata} datasets={datasets}/>
                <EditTestcaseButton testcase={metadata} />
                <DownloadTestCaseButton testCaseId={metadata.id} testCaseName={metadata.name}/>
                <DeleteTestCaseButton testCaseId={metadata.id} testCaseName={metadata.name}/>
            </div>
        </Card>
    </div>
}