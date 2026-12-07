"use server"

import {authenticatedServerFetch} from "@/lib/authenticated-server-fetch";
import {extractErrorDetails} from "@/lib/http-error";
import {TestCaseLanguage} from "@/models/dto/EvaluationData";

/** Saves a manual language correction for an owned test case. */
export default async function updateTestcaseLanguage(
    testcaseId: number,
    language: TestCaseLanguage
): Promise<void> {
    const response = await authenticatedServerFetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/dataset/testcase/${testcaseId}/language`,
        {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({language})
        }
    );

    if (!response.ok) {
        throw new Error(await extractErrorDetails(response));
    }
}