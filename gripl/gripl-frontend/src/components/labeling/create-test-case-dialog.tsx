"use client"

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

    function handleTestCaseCreation() {
        const testCaseName = (document.getElementById("test-case-name") as HTMLInputElement).value;
        if (!testCaseName) {
            showToast({title: "Please enter a name for the test case.", variant: "info"});
            return;
        }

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

        authenticatedFetch("/api/dataset/testcase", {
            method: "POST",
            body: formData,
        } as RequestInit).then(async response => {
            if (!response.ok) {
                throw new Error(await extractErrorDetails(response));
            }
            return response.json();
        }).then(id => {
            console.log("Created test case with ID:", id);
            router.push(`/labeling/${id}`)
            router.refresh()
            onOpenChange(false);
        }).catch(error => {
            console.error("There was an error creating the test case:", error);
            showError("Failed to create test case", toErrorMessage(error));
        })
    }

    return <Dialog open={open} onOpenChange={onOpenChange}>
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
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                    Cancel
                </Button>
                <Button type="submit" onClick={handleTestCaseCreation}>Create</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
}