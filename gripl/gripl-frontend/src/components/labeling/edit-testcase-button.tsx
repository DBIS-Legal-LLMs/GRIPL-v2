"use client"

import {useId, useState} from "react";
import {useRouter} from "next/navigation";
import {Pencil} from "lucide-react";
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
import {Button} from "@/components/ui/button";
import {Label} from "@/components/ui/label";
import {Input} from "@/components/ui/input";
import {
    EvaluationDataMeta,
    TestCaseLanguage
} from "@/models/dto/EvaluationData";
import updateTestcaseName from "@/actions/update-testcase-name";
import updateTestcaseLanguage from "@/actions/update-testcase-language";
import {useToast} from "@/components/ui/toast";
import {toErrorMessage} from "@/lib/http-error";

interface EditTestcaseButtonProps {
    testcase: EvaluationDataMeta;
}

/** Edits the test case name and allows correcting its detected language. */
export default function EditTestcaseButton({
    testcase
}: EditTestcaseButtonProps) {
    const router = useRouter();
    const {showError, showToast} = useToast();
    const nameId = useId();
    const languageId = useId();

    const [isOpen, setIsOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [name, setName] = useState(testcase.name ?? "");
    const [language, setLanguage] = useState<TestCaseLanguage | "">(
        testcase.language ?? ""
    );
    const [languageChanged, setLanguageChanged] = useState(false);

    function handleOpenChange(open: boolean) {
        if (isSaving) return;

        if (open) {
            setName(testcase.name ?? "");
            setLanguage(testcase.language ?? "");
            setLanguageChanged(false);
        }

        setIsOpen(open);
    }

    function handleLanguageChange(value: string) {
        if (value === "de" || value === "en" || value === "und") {
            setLanguage(value);
            setLanguageChanged(true);
        }
    }

    async function handleSave() {
        if (isSaving) return;

        const trimmedName = name.trim();
        if (!trimmedName) {
            showToast({
                title: "Please enter a name for the test case.",
                variant: "info"
            });
            return;
        }

        setIsSaving(true);
        try {
            if (trimmedName !== (testcase.name ?? "")) {
                await updateTestcaseName(testcase.id, trimmedName);
            }

            // Saving only the name must not turn an automatic language
            // into a manual override.
            if (languageChanged && language !== "") {
                await updateTestcaseLanguage(testcase.id, language);
            }

            showToast({
                title: "Test case updated.",
                variant: "success"
            });
            setIsOpen(false);
        } catch (error) {
            showError(
                "Failed to save all test case changes",
                `${toErrorMessage(error)} Some changes may already have been saved.`
            );
        } finally {
            router.refresh();
            setIsSaving(false);
        }
    }

    return (
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="z-10"
                    title="Edit test case"
                    aria-label="Edit test case"
                >
                    <Pencil className="h-4 w-4"/>
                </Button>
            </DialogTrigger>

            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Edit Test Case</DialogTitle>
                    <DialogDescription>
                        Update the name or correct the detected language.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <Label htmlFor={nameId}>Name</Label>
                        <Input
                            id={nameId}
                            value={name}
                            onChange={event => setName(event.target.value)}
                            disabled={isSaving}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor={languageId}>Language</Label>
                        <Select
                            value={language}
                            onValueChange={handleLanguageChange}
                            disabled={isSaving}
                        >
                            <SelectTrigger id={languageId} className="w-full">
                                <SelectValue placeholder="Detection pending"/>
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="de">German</SelectItem>
                                <SelectItem value="en">English</SelectItem>
                                <SelectItem value="und">Undetermined</SelectItem>
                            </SelectContent>
                        </Select>

                        <p className="text-xs text-muted-foreground">
                            {languageChanged
                                ? "This selection will be saved as a manual correction."
                                : testcase.languageManuallySet
                                    ? "Manually selected. Automatic detection will preserve this value."
                                    : testcase.language == null
                                        ? "Automatic language detection is pending."
                                        : "Automatically detected from the BPMN text."}
                        </p>
                    </div>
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
                        disabled={isSaving}
                        onClick={handleSave}
                    >
                        {isSaving ? "Saving…" : "Save"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}