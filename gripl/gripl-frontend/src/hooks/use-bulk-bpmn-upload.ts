"use client"

import {ChangeEvent, RefObject, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {Dataset} from "@/models/dto/Dataset";
import {useToast} from "@/components/ui/toast";
import {authenticatedFetch} from "@/lib/authenticated-fetch";
import {extractErrorDetails, toErrorMessage} from "@/lib/http-error";

export interface BulkBpmnUpload {
    inputRef: RefObject<HTMLInputElement | null>;
    isUploading: boolean;
    progress: { current: number; total: number } | null;
    openFileSelection: () => void;
    handleFileSelection: (event: ChangeEvent<HTMLInputElement>) => void;
    /** Uploads the given files as new test cases — used by the file picker and by drag & drop. */
    uploadFiles: (files: File[]) => Promise<void>;
}

/**
 * Bulk upload of BPMN files as new, initially unlabeled test cases into a
 * dataset. Based on BpmnUploadButton: a hidden file input (opened
 * programmatically by the caller) that additionally allows selecting
 * multiple files — plus `uploadFiles` for drag & drop.
 *
 * The caller renders the input (`inputRef`) and opens the file selection via
 * `openFileSelection`, e.g. from a dropdown menu item.
 */
export function useBulkBpmnUpload(dataset: Dataset): BulkBpmnUpload {
    const inputRef = useRef<HTMLInputElement | null>(null);

    const router = useRouter();
    const {showToast, showError} = useToast();

    // Track whether uploads are running and show progress.
    const [isUploading, setIsUploading] = useState(false);
    const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);

    function openFileSelection() {
        inputRef.current?.click();
    }

    async function uploadFile(file: File) {
        const formData = new FormData();

        // Reuses the request format from the create-test-case dialog so every
        // file becomes a normal, initially unlabeled test case in this dataset.
        // The test case is named after the file, extension included, like in Process Analysis.
        formData.append("bpmnFile", file, file.name);
        formData.append("name", file.name);
        formData.append(
            "expectedValues",
            new Blob([JSON.stringify([])], {type: "application/json"}),
            "expectedValues.json"
        );
        formData.append("datasetId", dataset.id.toString());

        const response = await authenticatedFetch("/api/dataset/testcase", {
            method: "POST",
            body: formData,
        });

        if (!response.ok) {
            throw new Error(await extractErrorDetails(response));
        }
    }

    async function uploadFiles(selectedFiles: File[]) {
        // Uses the same accepted file extensions as the Sandbox upload button.
        const validFiles = selectedFiles.filter((file) =>
            file.name.toLowerCase().endsWith(".bpmn") ||
            file.name.toLowerCase().endsWith(".xml")
        );

        const invalidFiles = selectedFiles.filter((file) => !validFiles.includes(file));

        if (invalidFiles.length > 0) {
            showToast({
                title: `${invalidFiles.length} file${invalidFiles.length === 1 ? "" : "s"} skipped`,
                description: "Only .bpmn and .xml files can be uploaded.",
                variant: "info",
            });
        }

        if (validFiles.length === 0) {
            return;
        }

        setIsUploading(true);
        setProgress({current: 0, total: validFiles.length});

        const failures: string[] = [];

        // Send one existing test-case request per file.
        // A failed file does not prevent the remaining files from being uploaded.
        for (const [index, file] of validFiles.entries()) {
            setProgress({current: index + 1, total: validFiles.length});

            try {
                await uploadFile(file);
            } catch (error) {
                failures.push(`${file.name}: ${toErrorMessage(error)}`);
            }
        }

        setIsUploading(false);
        setProgress(null);

        // Reload the dataset list after creation.
        router.refresh();

        const successfulUploads = validFiles.length - failures.length;

        if (successfulUploads > 0) {
            showToast({
                title: `${successfulUploads} BPMN file${successfulUploads === 1 ? "" : "s"} uploaded`,
                description: `Added to dataset "${dataset.name}".`,
                variant: "success",
            });
        }

        if (failures.length > 0) {
            showError("Some BPMN files could not be uploaded", failures.join(" "));
        }
    }

    async function handleFileSelection(event: ChangeEvent<HTMLInputElement>) {
        const selectedFiles = Array.from(event.target.files ?? []);
        event.target.value = "";
        await uploadFiles(selectedFiles);
    }

    return {inputRef, isUploading, progress, openFileSelection, handleFileSelection, uploadFiles};
}