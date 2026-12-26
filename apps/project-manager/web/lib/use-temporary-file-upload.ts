import { useMutation } from "@apollo/client/react";

import { graphql } from "@/gql";

const temporaryFileUploadCreateMutation = graphql(`
  mutation TemporaryFileUploadCreate(
    $input: [TemporaryFileUploadCreateInput!]!
  ) {
    temporaryFileUploadCreate(input: $input) {
      url
      resourceUrl
      fields {
        name
        value
      }
    }
  }
`);

export function useTemporaryFileUpload() {
  const [temporaryFileUploadCreate] = useMutation(
    temporaryFileUploadCreateMutation,
  );

  return async function upload(file: File): Promise<string> {
    const result = await temporaryFileUploadCreate({
      variables: {
        input: [
          {
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            fileSize: file.size,
          },
        ],
      },
    });
    const target = result.data?.temporaryFileUploadCreate[0];
    if (!target) throw new Error("No upload target");

    const form = new FormData();
    for (const { name, value } of target.fields) form.append(name, value);
    form.append("file", file);
    const response = await fetch(target.url, { method: "POST", body: form });
    if (!response.ok) throw new Error("Upload failed");
    return target.resourceUrl;
  };
}
