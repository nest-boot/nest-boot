import { MockedProvider } from "@apollo/client/testing/react";
import { afterEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import { MarkdownField } from "@/app/_authenticated/workspaces/$workspaceSlug/components/markdown-field";
import { SelectedWorkspaceProvider } from "@/app/_authenticated/workspaces/$workspaceSlug/contexts/selected-workspace-context";
import {
  FileImportStatusDocument,
  TemporaryFileUploadCreateDocument,
  WorkspaceFileCreateDocument,
} from "@/gql/graphql";
import enFile from "../../../locales/en/file.json";
import zhFile from "../../../locales/zh/file.json";
import { renderWithRouter } from "./test-providers";

afterEach(() => {
  vi.restoreAllMocks();
});

it.each(["en", "zh"] as const)(
  "resumes an image import from the %s editor",
  async (language) => {
    const copy = language === "en" ? enFile : zhFile;
    const originalSource = "https://example.org/tmp/image.png";
    const uploadUrl = "https://example.org/uploads";
    const file = new File(["image"], "image.png", { type: "image/png" });
    const upload = vi
      .spyOn(window, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));
    const accepted = vi.fn(() => ({
      data: { workspaceFileCreate: { id: "accepted-id" } },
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
              query: TemporaryFileUploadCreateDocument,
              variables: {
                input: [
                  { name: file.name, mimeType: file.type, fileSize: file.size },
                ],
              },
            },
            result: {
              data: {
                temporaryFileUploadCreate: [
                  {
                    url: uploadUrl,
                    resourceUrl: originalSource,
                    fields: [{ name: "key", value: "tmp/image.png" }],
                  },
                ],
              },
            },
          },
          {
            request: {
              query: WorkspaceFileCreateDocument,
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
            workflowSettings: null,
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
    const insert = page.getByRole("button", { name: copy.insert_image });
    await expect.element(insert).toBeVisible();
    const picker =
      document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await expect.element(picker).not.toBeVisible();
    await userEvent.upload(picker, file);
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(copy.import_accepted);
    await expect.element(insert).toBeDisabled();
    await page.getByRole("button", { name: copy.check_status }).click();
    await expect
      .element(page.getByLabelText("Body"))
      .toHaveValue("![image.png](</files/image.png>)");
    expect(upload).toHaveBeenCalledExactlyOnceWith(uploadUrl, {
      method: "POST",
      body: expect.any(FormData),
    });
    const form = upload.mock.calls[0][1]?.body as FormData;
    expect(form.get("key")).toBe("tmp/image.png");
    expect(form.get("file")).toMatchObject({
      name: file.name,
      size: file.size,
    });
    expect(accepted).toHaveBeenCalledTimes(1);
  },
);
