"use client"

import {useId, useState} from "react";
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import {Label} from "@/components/ui/label";
import {useToast} from "@/components/ui/toast";
import {Dataset} from "@/models/dto/Dataset";
import {EvaluationDataMeta} from "@/models/dto/EvaluationData";
import {authenticatedFetch} from "@/lib/authenticated-fetch";
import {extractErrorDetails, toErrorMessage} from "@/lib/http-error";

interface DuplicateTestcaseButtonProps {
    testcase: EvaluationDataMeta;
    datasets: Dataset[];
}

/**
 * Reuses the dialog pattern from EditTestcaseButton and the authenticated
 * request/error handling used by CreateTestCaseButton.
 */
export default function DuplicateTestcaseButton({
    testcase,
    datasets
}: DuplicateTestcaseButtonProps) {
    const router = useRouter();
    const {showToast, showError} = useToast();
    const selectId = useId();
    const [isOpen, setIsOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [targetDatasetId, setTargetDatasetId] = useState("");

    function handleOpenChange(open: boolean) {
        if (isSaving) return;

        if (open) {
            setTargetDatasetId(testcase.datasetId?.toString() ?? "");
        }
        setIsOpen(open);
    }

    async function handleDuplicate() {
        if (isSaving || !targetDatasetId) return;

        setIsSaving(true);
        try {
            const response = await authenticatedFetch(
                `/api/dataset/testcase/${testcase.id}/duplicate`,
                {
                    method: "POST",
                    headers: {"Content-Type": "application/json"},
                    body: JSON.stringify({
                        targetDatasetId: Number(targetDatasetId)
                    })
                }
            );

            if (!response.ok) {
                throw new Error(await extractErrorDetails(response));
            }

            const target = datasets.find(
                dataset => dataset.id.toString() === targetDatasetId
            );

            showToast({
                title: "Test case duplicated.",
                description: `The copy was added to ${target?.name ?? "the selected dataset"}.`,
                variant: "success"
            });
            setIsOpen(false);
            router.refresh();
        } catch (error) {
            showError("Failed to duplicate the test case", toErrorMessage(error));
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
                    size="icon"
                    title="Duplicate test case"
                    aria-label="Duplicate test case"
                >
                    <Copy className="h-4 w-4"/>
                </Button>
            </DialogTrigger>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Duplicate Test Case</DialogTitle>
                    <DialogDescription>
                        Copy “{testcase.name || "Test Case"}” with its model and
                        label assignments into the selected dataset.
                        The original stays in its current dataset.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-2 py-4">
                    <Label htmlFor={selectId}>Target dataset</Label>
                    <Select
                        value={targetDatasetId}
                        onValueChange={setTargetDatasetId}
                        disabled={isSaving}
                    >
                        <SelectTrigger id={selectId} className="w-full">
                            <SelectValue placeholder="Select a dataset"/>
                        </SelectTrigger>
                        <SelectContent>
                            {datasets.map(dataset => (
                                <SelectItem
                                    key={dataset.id}
                                    value={dataset.id.toString()}
                                >
                                    {dataset.name}
                                    {dataset.id === testcase.datasetId
                                        ? " (current dataset)"
                                        : ""}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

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
                        disabled={isSaving || !targetDatasetId}
                        onClick={handleDuplicate}
                    >
                        {isSaving ? "Duplicating…" : "Duplicate"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}