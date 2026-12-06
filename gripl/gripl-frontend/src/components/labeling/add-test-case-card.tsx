"use client"

import {Card} from "@/components/ui/card";
import {Plus} from "lucide-react";

interface AddTestCaseCardProps {
    onClick: () => void;
}

/**
 * Dashed tile at the end of a dataset's test case grid. Opens the
 * create-test-case dialog — clearly recognizable as "add a new one here".
 */
export default function AddTestCaseCard({onClick}: AddTestCaseCardProps) {
    return <button
        type="button"
        onClick={onClick}
        className="h-full w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label="Add a test case"
    >
        <Card className="h-full border-2 border-dashed bg-muted/40 shadow-none transition-colors hover:border-primary/60 hover:bg-primary/5">
            <div className="flex h-full min-h-44 flex-col items-center justify-center gap-2 p-6 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Plus className="h-6 w-6"/>
                </div>
                <p className="text-sm font-semibold">Add Test Case</p>
                <p className="text-xs text-muted-foreground">Create a new test case in this dataset</p>
            </div>
        </Card>
    </button>
}