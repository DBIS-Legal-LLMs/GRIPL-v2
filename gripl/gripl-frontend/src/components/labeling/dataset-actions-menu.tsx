"use client"

import {useRef, useState} from "react";
import {Button} from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import {Copy, Download, MoreVertical, Pencil, Plus, Trash2, Upload} from "lucide-react";
import {Spinner} from "@/components/ui/spinner";
import {Dataset} from "@/models/dto/Dataset";
import {useToast} from "@/components/ui/toast";
import {toErrorMessage} from "@/lib/http-error";
import {BulkBpmnUpload} from "@/hooks/use-bulk-bpmn-upload";
import {exportDatasets} from "@/components/labeling/export-datasets-button";
import EditDatasetDialog from "@/components/labeling/edit-dataset-dialog";
import DeleteDatasetDialog from "@/components/labeling/delete-dataset-dialog";
import DuplicateDatasetDialog from "@/components/labeling/duplicate-dataset-dialog";

interface DatasetActionsMenuProps {
    dataset: Dataset;
    testCaseCount: number;
    /** Opens the create-test-case dialog. Its state lives in the parent
        (DatasetListItem) so the "add test case" tile in the expanded grid can
        open it as well. */
    onCreateTestCase: () => void;
    /** Shared bulk-upload state (lives in DatasetListItem) so the "add test
        case" tile can show progress and accept drag & drop uploads too. */
    upload: BulkBpmnUpload;
}

/**
 * All per-dataset actions behind a single three-dots menu, so the dataset row
 * stays clean. The dialogs are rendered OUTSIDE the dropdown menu: the menu
 * content unmounts when it closes, which would instantly close a dialog that
 * lives inside it.
 */
export default function DatasetActionsMenu({dataset, testCaseCount, onCreateTestCase, upload}: DatasetActionsMenuProps) {
    const [editOpen, setEditOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [duplicateOpen, setDuplicateOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const {showError} = useToast();

    // Opening a dialog straight from a menu item freezes the page: Radix keeps
    // the closing menu's focus trap alive during its exit animation, and it
    // fights the opening dialog's focus trap in an infinite focus loop (known
    // Radix issue). So the dialog open is deferred until the menu has fully
    // closed — the menu's onCloseAutoFocus below is the first moment its focus
    // trap is gone.
    const pendingDialogRef = useRef<(() => void) | null>(null);

    function openDialogAfterMenuClose(open: () => void) {
        pendingDialogRef.current = open;
    }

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
            <DropdownMenuContent
                align="end"
                className="w-56"
                onCloseAutoFocus={(event) => {
                    const openDialog = pendingDialogRef.current;
                    if (!openDialog) return;
                    // A dialog is about to open — don't restore focus to the
                    // trigger, the dialog's focus trap takes over from here.
                    event.preventDefault();
                    pendingDialogRef.current = null;
                    openDialog();
                }}
            >
                <DropdownMenuLabel className="truncate">{dataset.name}</DropdownMenuLabel>
                <DropdownMenuSeparator/>
                <DropdownMenuItem onSelect={() => openDialogAfterMenuClose(onCreateTestCase)}>
                    <Plus/>
                    Create Test Case
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={upload.openFileSelection} disabled={upload.isUploading}>
                    <Upload/>
                    {uploadLabel}
                </DropdownMenuItem>
                <DropdownMenuSeparator/>
                <DropdownMenuItem onSelect={() => openDialogAfterMenuClose(() => setEditOpen(true))}>
                    <Pencil/>
                    Edit dataset
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => openDialogAfterMenuClose(() => setDuplicateOpen(true))}>
                    <Copy/>
                    Duplicate dataset
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void handleExport()} disabled={isExporting}>
                    {isExporting ? <Spinner className="h-4 w-4"/> : <Download/>}
                    Export dataset
                </DropdownMenuItem>
                <DropdownMenuSeparator/>
                <DropdownMenuItem
                    onSelect={() => openDialogAfterMenuClose(() => setDeleteOpen(true))}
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
        <EditDatasetDialog dataset={dataset} open={editOpen} onOpenChange={setEditOpen}/>
        <DuplicateDatasetDialog
            dataset={dataset}
            testCaseCount={testCaseCount}
            open={duplicateOpen}
            onOpenChange={setDuplicateOpen}
        />
        <DeleteDatasetDialog
            dataset={dataset}
            testCaseCount={testCaseCount}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
        />
    </>
}