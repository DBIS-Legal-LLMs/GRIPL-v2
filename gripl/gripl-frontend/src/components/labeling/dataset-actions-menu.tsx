"use client"

import {useState} from "react";
import {Button} from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {Download, MoreVertical, Pencil, Plus, Trash2, Upload} from "lucide-react";
import {Spinner} from "@/components/ui/spinner";
import {Dataset} from "@/models/dto/Dataset";
import {useToast} from "@/components/ui/toast";
import {toErrorMessage} from "@/lib/http-error";
import {useBulkBpmnUpload} from "@/hooks/use-bulk-bpmn-upload";
import {exportDatasets} from "@/components/labeling/export-datasets-button";
import CreateTestCaseDialog from "@/components/labeling/create-test-case-dialog";
import EditDatasetDialog from "@/components/labeling/edit-dataset-dialog";
import DeleteDatasetDialog from "@/components/labeling/delete-dataset-dialog";

interface DatasetActionsMenuProps {
    dataset: Dataset;
    testCaseCount: number;
}

/**
 * All per-dataset actions behind a single three-dots menu, so the dataset row
 * stays clean. The dialogs are rendered OUTSIDE the dropdown menu: the menu
 * content unmounts when it closes, which would instantly close a dialog that
 * lives inside it.
 */
export default function DatasetActionsMenu({dataset, testCaseCount}: DatasetActionsMenuProps) {
    const [createOpen, setCreateOpen] = useState(false);
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const {showError} = useToast();
    const upload = useBulkBpmnUpload(dataset);

    async function handleExport() {
        setIsExporting(true);
        try {
            await exportDatasets(dataset);
        } catch (error) {
            console.error("There was an error exporting the dataset:", error);
            showError("Failed to export", toErrorMessage(error));
        } finally {
            setIsExporting(false);
        }
    }

    const uploadLabel = upload.progress
        ? `Uploading ${upload.progress.current}/${upload.progress.total}`
        : "Upload BPMN files";

    return <>
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground"
                    title={upload.isUploading ? uploadLabel : "Dataset actions"}
                    aria-label={`Actions for dataset ${dataset.name}`}
                >
                    {upload.isUploading ? <Spinner className="h-5 w-5"/> : <MoreVertical className="h-5 w-5"/>}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate">{dataset.name}</DropdownMenuLabel>
                <DropdownMenuSeparator/>
                <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
                    <Plus/>
                    Create Test Case
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={upload.openFileSelection} disabled={upload.isUploading}>
                    <Upload/>
                    {uploadLabel}
                </DropdownMenuItem>
                <DropdownMenuSeparator/>
                <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                    <Pencil/>
                    Edit dataset
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleExport()} disabled={isExporting}>
                    {isExporting ? <Spinner className="h-4 w-4"/> : <Download/>}
                    Export dataset
                </DropdownMenuItem>
                <DropdownMenuSeparator/>
                <DropdownMenuItem
                    onSelect={() => setDeleteOpen(true)}
                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                >
                    <Trash2/>
                    Delete dataset
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>

        {/* Hidden file input for the bulk upload — lives next to the menu so it
            stays mounted while the dropdown is closed. */}
        <input
            ref={upload.inputRef}
            type="file"
            accept=".bpmn,.xml"
            multiple
            className="hidden"
            onChange={upload.handleFileSelection}
        />

        {/* Dialogs outside the dropdown content, so they survive the menu closing. */}
        <CreateTestCaseDialog dataset={dataset} open={createOpen} onOpenChange={setCreateOpen}/>
        <EditDatasetDialog dataset={dataset} open={editOpen} onOpenChange={setEditOpen}/>
        <DeleteDatasetDialog
            dataset={dataset}
            testCaseCount={testCaseCount}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
        />
    </>
}