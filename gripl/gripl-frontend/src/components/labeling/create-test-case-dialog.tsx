"use client"

import {useState} from "react";
import {Button} from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle
} from "@/components/ui/dialog";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {useRouter} from "next/navigation";
import emptyDiagram from "@/data/empty-diagram.bpmn";
import {Dataset} from "@/models/dto/Dataset";
import {useToast} from "@/components/ui/toast";
import {Spinner} from "@/components/ui/spinner";
import {extractErrorDetails, toErrorMessage} from "@/lib/http-error";
import {authenticatedFetch} from "@/lib/authenticated-fetch";

interface CreateTestCaseDialogProps {
    dataset: Dataset;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

/**
 * Controlled dialog (open state lives in the parent, e.g. DatasetActionsMenu)
 * so it can be opened from a dropdown menu item — the dialog must not be a
 * child of the dropdown content, which unmounts when the menu closes.
 */
export default function CreateTestCaseDialog({dataset, open, onOpenChange}: CreateTestCaseDialogProps) {

    const router = useRouter()
    const {showToast, showError} = useToast()
    // Guard against double-clicks on "Create": without it, a second click while
    // the first request is still in flight fires a second POST and creates a
    // second test case (observed on slower machines where the request takes
    // long enough for a double-click to land).
    const [isCreating, setIsCreating] = useState(false)

    function handleOpenChange(nextOpen: boolean) {
        if (!isCreating) onOpenChange(nextOpen)
    }

    async function handleTestCaseCreation() {
        if (isCreating) return;

        const testCaseName = (document.getElementById("test-case-name") as HTMLInputElement).value;
        if (!testCaseName) {
            showToast({title: "Please enter a name for the test case.", variant: "info"});
            return;
        }

        setIsCreating(true)
        try {
            const xmlBlob = new Blob([emptyDiagram as string], { type: "application/xml" });
            const formData = new FormData();
            formData.append("bpmnFile", xmlBlob, "diagram.bpmn");
            formData.append("name", testCaseName);
            const expectedValuesBlob = new Blob(
                [JSON.stringify([])],
                { type: 'application/json' }
            );
            formData.append('expectedValues', expectedValuesBlob, 'expectedValues.json');
            formData.append("datasetId", dataset.id.toString());

            const response = await authenticatedFetch("/api/dataset/testcase", {
                method: "POST",
                body: formData,
            } as RequestInit);
            if (!response.ok) {
                throw new Error(await extractErrorDetails(response));
            }
            const id = await response.json();
            console.log("Created test case with ID:", id);
            onOpenChange(false);
            router.push(`/labeling/${id}`)
            router.refresh()
        } catch (error) {
            console.error("There was an error creating the test case:", error);
            showError("Failed to create test case", toErrorMessage(error));
        } finally {
            setIsCreating(false)
        }
    }

    return <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Create Test Case for dataset {dataset.name}</DialogTitle>
                <DialogDescription>Create a new test case for the evaluation pipeline.</DialogDescription>
            </DialogHeader>
            <div>
                <div className="space-y-4 py-2 pb-4">
                    <div className="space-y-2">
                        <Label htmlFor="test-case-name">Name</Label>
                        <Input id="test-case-name" placeholder={"name"}/>
                    </div>
                </div>
            </div>
            <DialogFooter>
                <Button variant="outline" disabled={isCreating} onClick={() => handleOpenChange(false)}>
                    Cancel
                </Button>
                <Button type="submit" disabled={isCreating} onClick={handleTestCaseCreation}>
                    {isCreating ? <Spinner size="small" className="mr-2 h-4 w-4"/> : null}
                    {isCreating ? "Creating…" : "Create"}
                </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}