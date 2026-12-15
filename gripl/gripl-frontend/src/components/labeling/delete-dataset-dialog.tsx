"use client"

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import deleteDataset from "@/actions/delete-dataset";
import {useRouter} from "next/navigation";
import {Dataset} from "@/models/dto/Dataset";

interface DeleteDatasetDialogProps {
    dataset: Dataset;
    testCaseCount: number;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/**
 * Controlled dialog (open state lives in the parent, e.g. DatasetActionsMenu)
 * so it can be opened from a dropdown menu item — the dialog must not be a
 * child of the dropdown content, which unmounts when the menu closes.
 */
export default function DeleteDatasetDialog({dataset, testCaseCount, open, onOpenChange}: DeleteDatasetDialogProps) {

    const router = useRouter()

    function handleDatasetDeletion() {
        deleteDataset(dataset.id).then(() => {
            onOpenChange(false)
            router.refresh()
        })
    }

    return <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Delete Dataset {dataset.name}</DialogTitle>
                <DialogDescription>
                    Are you sure you want to delete the dataset &apos;{dataset.name}&apos; and
                    all <strong>{testCaseCount}</strong> test case{testCaseCount === 1 ? "" : "s"} incl. their labels?
                    This action cannot be undone. Export the dataset first if you want to keep a copy.
                </DialogDescription>
            </DialogHeader>
            <DialogFooter>
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Cancel
                </Button>
                <Button variant="destructive" type="submit" onClick={handleDatasetDeletion}>Delete</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}