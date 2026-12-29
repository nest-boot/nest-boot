import { useApolloClient, useMutation } from "@apollo/client/react";
import { useEffect, useRef, useState } from "react";

import { graphql } from "@/gql";
import { useTemporaryFileUpload } from "@/lib/use-temporary-file-upload";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { workspaceRequest } from "./workspace-form";

const WORKSPACE_FILE_CREATE = graphql(`
  mutation WorkspaceFileCreate($input: WorkspaceFileCreateInput!) {
    workspaceFileCreate(input: $input) {
      id
    }
  }
`);

const status = graphql(`
  query FileImportStatus($id: ID!) {
    currentWorkspace {
      id
      file(id: $id) {
        status
        url
      }
    }
  }
`);

export function useWorkspaceFileCreate() {
  const client = useApolloClient();
  const { slug } = useSelectedWorkspaceContext();
  const upload = useTemporaryFileUpload();
  const [workspaceFileCreateMutation] = useMutation(WORKSPACE_FILE_CREATE);
  const [accepted, setAccepted] = useState<{
    id: string;
    filename: string;
    slug: string;
  } | null>(null);
  const pendingFile = accepted?.slug === slug ? accepted : null;
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    setAccepted(null);
    return () => request.current?.abort();
  }, [slug]);

  async function workspaceFileCreate(source?: File, alt?: string | null) {
    if (request.current) throw new Error("File import is already in progress");
    const task = new AbortController();
    request.current = task;
    const context = {
      ...workspaceRequest(slug),
      queryDeduplication: false,
      fetchOptions: { signal: task.signal },
    };
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      let importFile = source ? null : pendingFile;
      if (!importFile) {
        if (!source) throw new Error("No file selected");
        const originalSource = await upload(source);
        task.signal.throwIfAborted();
        const result = await workspaceFileCreateMutation({
          variables: { input: { originalSource, filename: source.name, alt } },
          context,
        });
        task.signal.throwIfAborted();
        const id = result.data?.workspaceFileCreate.id;
        if (!id) throw new Error("File import was not accepted");
        importFile = { id, filename: source.name, slug };
        setAccepted(importFile);
      }

      const deadline = Date.now() + 30_000;
      timeout = setTimeout(() => task.abort(), 30_000);
      let delay = 300;
      for (;;) {
        task.signal.throwIfAborted();
        const { data } = await client.query({
          query: status,
          variables: { id: importFile.id },
          context,
          errorPolicy: "none",
          fetchPolicy: "no-cache",
        });
        task.signal.throwIfAborted();
        const file = data?.currentWorkspace?.file;
        if (!file || file.status === "FAILED" || file.status === "DELETING") {
          setAccepted(null);
          throw new Error("File import failed");
        }
        if (file.status === "READY" && file.url) {
          setAccepted(null);
          return {
            id: importFile.id,
            url: file.url,
            filename: importFile.filename,
          };
        }
        await new Promise((resolve) =>
          setTimeout(resolve, Math.min(delay, deadline - Date.now())),
        );
        delay = Math.min(delay * 2, 3000);
      }
    } finally {
      clearTimeout(timeout);
      request.current = null;
    }
  }

  return { workspaceFileCreate, pendingFile, dismiss: () => setAccepted(null) };
}
