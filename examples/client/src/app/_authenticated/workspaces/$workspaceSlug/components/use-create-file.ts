import { useApolloClient, useMutation } from "@apollo/client/react";
import { useEffect, useRef } from "react";

import { graphql } from "@/gql";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { workspaceRequest } from "./workspace-form";
import type { CreateFileInput } from "@/gql/graphql";

const create = graphql(`
  mutation CreateWorkspaceFile($input: CreateFileInput!) {
    createFile(input: $input) {
      id
    }
  }
`);

const status = graphql(`
  query FileImportStatus($id: ID!) {
    file(id: $id) {
      status
      url
    }
  }
`);

export function useCreateFile() {
  const client = useApolloClient();
  const { slug } = useSelectedWorkspaceContext();
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), [slug]);
  const [submit] = useMutation(create);
  return async (input: CreateFileInput) => {
    request.current?.abort();
    const task = new AbortController();
    request.current = task;
    const context = {
      ...workspaceRequest(slug),
      fetchOptions: { signal: task.signal },
    };
    const result = await submit({ variables: { input }, context });
    const id = result.data?.createFile.id;
    if (!id) throw new Error("File import was not accepted");
    let delay = 300;
    for (;;) {
      task.signal.throwIfAborted();
      const { data } = await client.query({
        query: status,
        variables: { id },
        context,
        fetchPolicy: "no-cache",
      });
      const file = data?.file;
      if (file?.status === "READY" && file.url) return file.url;
      if (!file || file.status === "FAILED" || file.status === "DELETING")
        throw new Error("File import failed");
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, 3000);
    }
  };
}
