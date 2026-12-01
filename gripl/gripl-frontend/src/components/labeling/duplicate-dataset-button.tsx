"use client"

import {useState} from "react";
import {useRouter} from "next/navigation";
import {Copy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from "@/components/ui/dialog";
import {useToast} from "@/components/ui/toast";
import {Dataset} from "@/models/dto/Dataset";
import {authenticatedFetch} from "@/lib/authenticated-fetch";
import {extractErrorDetails, toErrorMessage} from "@/lib/http-error";

interface DuplicateDatasetButtonProps {
    dataset: Dataset;
    testCaseCount: number;
}

/**
 * Reuses the dataset dialog layout from DeleteDatasetButton and the
 * authenticated request/error handling from DuplicateTestcaseButton.
 */
export default function DuplicateDatasetButton({
    dataset,
    testCaseCount
}: DuplicateDatasetButtonProps) {
    const router = useRouter();
    const {showToast, showError} = useToast();
    const [isOpen, setIsOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    function handleOpenChange(open: boolean) {
        if (!isSaving) setIsOpen(open);
    }

    async function handleDuplicate() {
        if (isSaving) return;

        setIsSaving(true);
        try {
            const response = await authenticatedFetch(
                `/api/dataset/${dataset.id}/duplicate`,
                {method: "POST"}
            );

            if (!response.ok) {
                throw new Error(await extractErrorDetails(response));
            }

            showToast({
                title: "Dataset duplicated.",
                description: `Created “${dataset.name} (copy)”.`,
                variant: "success"
            });
            setIsOpen(false);
            router.refresh();
        } catch (error) {
            showError("Failed to duplicate the dataset", toErrorMessage(error));
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    className="h-full w-20 aspect-square p-0"
                    title="Duplicate dataset"
                    aria-label="Duplicate dataset"
                >
                    <Copy/>
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Duplicate Dataset</DialogTitle>
                    <DialogDescription>
                        Create a copy of “{dataset.name}” with all {testCaseCount}
                        {" "}test case{testCaseCount === 1 ? "" : "s"} and their
                        label assignments. The new dataset will be named
                        {" "}“{dataset.name} (copy)”.
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isSaving}
                        onClick={() => handleOpenChange(false)}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        disabled={isSaving}
                        onClick={handleDuplicate}
                    >
                        {isSaving ? "Duplicating…" : "Duplicate"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}