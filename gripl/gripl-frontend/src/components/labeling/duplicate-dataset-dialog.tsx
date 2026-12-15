"use client"

import {useState} from "react";
import {useRouter} from "next/navigation";
import {Button} from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from "@/components/ui/dialog";
import {useToast} from "@/components/ui/toast";
import {Dataset} from "@/models/dto/Dataset";
import {authenticatedFetch} from "@/lib/authenticated-fetch";
import {extractErrorDetails, toErrorMessage} from "@/lib/http-error";

interface DuplicateDatasetDialogProps {
    dataset: Dataset;
    testCaseCount: number;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/**
 * Controlled dialog (open state lives in the parent, e.g. DatasetActionsMenu)
 * so it can be opened from a dropdown menu item — the dialog must not be a
 * child of the dropdown content, which unmounts when the menu closes.
 * Logic from PR #128's DuplicateDatasetButton.
 */
export default function DuplicateDatasetDialog({dataset, testCaseCount, open, onOpenChange}: DuplicateDatasetDialogProps) {
    const router = useRouter();
    const {showToast, showError} = useToast();
    const [isSaving, setIsSaving] = useState(false);

    function handleOpenChange(nextOpen: boolean) {
        if (!isSaving) onOpenChange(nextOpen);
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
                description: `Created "${dataset.name} (copy)".`,
                variant: "success"
            });
            onOpenChange(false);
            router.refresh();
        } catch (error) {
            showError("Failed to duplicate the dataset", toErrorMessage(error));
        } finally {
            setIsSaving(false);
        }
    }

    return <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Duplicate Dataset</DialogTitle>
                <DialogDescription>
                    Create a copy of &quot;{dataset.name}&quot; with all {testCaseCount}{" "}
                    test case{testCaseCount === 1 ? "" : "s"} and their label assignments.
                    The new dataset will be named &quot;{dataset.name} (copy)&quot;.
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
}