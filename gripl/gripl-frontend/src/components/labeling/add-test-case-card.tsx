"use client"

import {useRef, useState} from "react";
import {Card} from "@/components/ui/card";
import {Plus, Upload} from "lucide-react";
import {Spinner} from "@/components/ui/spinner";

interface AddTestCaseCardProps {
    onClick: () => void;
    /** Uploads dropped BPMN/XML files as new test cases into this dataset. */
    onFilesDropped: (files: File[]) => void;
    isUploading: boolean;
    progress?: { current: number; total: number } | null;
}

/**
 * Dashed tile at the end of a dataset's test case grid. A click opens the
 * create-test-case dialog; BPMN/XML files can also be dragged onto it and are
 * uploaded as new test cases. Clearly recognizable as "add something here".
 */
export default function AddTestCaseCard({onClick, onFilesDropped, isUploading, progress}: AddTestCaseCardProps) {
    const [isDragging, setIsDragging] = useState(false);
    // dragenter/dragleave also fire when moving between child elements — the
    // depth counter keeps the highlight on until the pointer actually leaves.
    const dragDepthRef = useRef(0);

    function handleDragEnter(event: React.DragEvent) {
        event.preventDefault();
        dragDepthRef.current += 1;
        setIsDragging(true);
    }

    function handleDragOver(event: React.DragEvent) {
        // preventDefault is required for the browser to allow dropping.
        event.preventDefault();
    }

    function handleDragLeave() {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDragging(false);
    }

    function handleDrop(event: React.DragEvent) {
        event.preventDefault();
        dragDepthRef.current = 0;
        setIsDragging(false);
        if (isUploading) return;
        onFilesDropped(Array.from(event.dataTransfer.files));
    }

    return <div
        className="h-full w-full"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
    >
        <button
            type="button"
            onClick={onClick}
            disabled={isUploading}
            className="h-full w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
            aria-label="Add a test case"
        >
            <Card className={`h-full border-2 border-dashed shadow-none transition-colors ${
                isDragging ? "border-primary bg-primary/10" : "bg-muted/40 hover:border-primary/60 hover:bg-primary/5"
            }`}>
                {isUploading ? (
                    <div className="flex h-full min-h-44 flex-col items-center justify-center gap-2 p-6 text-center">
                        <Spinner className="h-8 w-8 text-primary"/>
                        <p className="text-sm font-semibold">
                            {progress ? `Uploading ${progress.current}/${progress.total}…` : "Uploading…"}
                        </p>
                        <p className="text-xs text-muted-foreground">Adding test cases to this dataset</p>
                    </div>
                ) : (
                    <div className="flex h-full min-h-44 flex-col items-center justify-center gap-2 p-6 text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                            {isDragging ? <Upload className="h-6 w-6"/> : <Plus className="h-6 w-6"/>}
                        </div>
                        <p className="text-sm font-semibold">Add Test Case</p>
                        <p className="text-xs text-muted-foreground">Create a new test case in this dataset</p>
                        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                            <Upload className="h-3.5 w-3.5"/>
                            or drop BPMN / XML files here
                        </p>
                    </div>
                )}
            </Card>
        </button>
    </div>
}