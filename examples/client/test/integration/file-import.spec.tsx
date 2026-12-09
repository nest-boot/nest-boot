import { MockedProvider } from "@apollo/client/testing/react";
import { expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { MarkdownField } from "@/app/_authenticated/workspaces/$workspaceSlug/components/markdown-field";
import { SelectedWorkspaceProvider } from "@/app/_authenticated/workspaces/$workspaceSlug/contexts/selected-workspace-context";
import {
  CreateWorkspaceFileDocument,
  FileImportStatusDocument,
} from "@/gql/graphql";
import enFile from "../../public/locales/en/file.json";
import zhFile from "../../public/locales/zh/file.json";
import { renderWithRouter } from "./test-providers";

const upload = vi.hoisted(() => vi.fn());
vi.mock("@/lib/upload-temporary-file", () => ({
  useTemporaryFileUpload: () => upload,
}));

it.each(["en", "zh"] as const)(
  "resumes an image import from the %s editor",
  async (language) => {
    const copy = language === "en" ? enFile : zhFile;
    const originalSource = "https://example.org/tmp/image.png";
    upload.mockReset().mockResolvedValue(originalSource);
    const accepted = vi.fn(() => ({
      data: { createWorkspaceFile: { id: "accepted-id" } },
    }));
    const read = {
      query: FileImportStatusDocument,
      variables: { id: "accepted-id" },
    };
    const { i18n } = await renderWithRouter(() => (
      <MockedProvider
        mocks={[
          {
            request: {
              query: CreateWorkspaceFileDocument,
              variables: { input: { filename: "image.png", originalSource } },
            },
            result: accepted,
          },
          { request: read, error: new Error("offline") },
          {
            request: read,
            result: {
              data: {
                currentWorkspace: {
                  id: "ws",
                  file: { status: "READY", url: "/files/image.png" },
                },
              },
            },
          },
        ]}
      >
        <SelectedWorkspaceProvider
          value={{
            id: "ws",
            name: "Example",
            slug: "example",
            language: "en",
            timezone: "UTC",
            createdAt: "",
            updatedAt: "",
          }}
        >
          <MarkdownField
            name="body"
            label="Body"
            canUpload
            onUploading={() => {}}
          />
        </SelectedWorkspaceProvider>
      </MockedProvider>
    ));
    i18n.addResourceBundle(language, "file", copy);
    await i18n.changeLanguage(language);
    await page
      .getByLabelText(copy.insert_image)
      .upload(new File(["image"], "image.png", { type: "image/png" }));
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(copy.import_accepted);
    await page.getByRole("button", { name: copy.check_status }).click();
    await expect
      .element(page.getByLabelText("Body"))
      .toHaveValue("![image.png](</files/image.png>)");
    expect(upload).toHaveBeenCalledTimes(1);
    expect(accepted).toHaveBeenCalledTimes(1);
  },
);
