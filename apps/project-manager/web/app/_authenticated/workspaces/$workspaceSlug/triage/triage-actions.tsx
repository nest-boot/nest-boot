import { useMutation } from "@apollo/client/react";
import { Check, Clock, Copy, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { graphql } from "@/gql";
import { workspaceRequest } from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { IssueRelationForm } from "../issues/$issueId/components/issue-relation-form";
import type { IssueTriageInput } from "@/gql/graphql";

const issueTriageMutation = graphql(`
  mutation IssueTriage($id: ID!, $input: IssueTriageInput!) {
    issueTriage(id: $id, input: $input) {
      id
    }
  }
`);

export function TriageActions({
  issueId,
  snoozed,
  refresh,
}: {
  issueId: string;
  snoozed: boolean;
  refresh: () => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [mode, setMode] = useState<"duplicate" | "snooze" | null>(null);
  const [until, setUntil] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [issueTriage] = useMutation(issueTriageMutation, {
    context: workspaceRequest(workspace.slug),
  });

  async function apply(input: IssueTriageInput) {
    setPending(true);
    setFailed(false);
    try {
      await issueTriage({ variables: { id: issueId, input } });
      setMode(null);
      await refreshAfterMutation(refresh, { retryInPage: true });
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  if (mode === "duplicate") {
    return (
      <div className="space-y-2">
        <p className="text-muted-foreground text-sm">
          {t("triage.transfer_attachments")}
        </p>
        <IssueRelationForm
          issueId={issueId}
          relation={null}
          onDuplicate={async (relatedIssueId) => {
            await issueTriage({
              variables: {
                id: issueId,
                input: { action: "DUPLICATE", relatedIssueId },
              },
            });
          }}
          onSaved={() => {
            setMode(null);
            return refreshAfterMutation(refresh, { retryInPage: true });
          }}
          onCancel={() => setMode(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {mode === "snooze" ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void apply({
              action: "SNOOZE",
              until: new Date(until).toISOString(),
            });
          }}
        >
          <Input
            type="datetime-local"
            required
            label={t("triage.until")}
            value={until}
            onChange={(event) => setUntil(event.target.value)}
          />
          <Button
            size="sm"
            type="submit"
            disabled={pending || !until || Date.parse(until) <= Date.now()}
          >
            {t("common:action.save")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            type="button"
            disabled={pending}
            onClick={() => setMode(null)}
          >
            {t("common:action.cancel")}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            disabled={pending}
            onClick={() => void apply({ action: "ACCEPT" })}
          >
            <Check />
            {t("triage.accept")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => void apply({ action: "DECLINE" })}
          >
            <X />
            {t("triage.decline")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => setMode("duplicate")}
          >
            <Copy />
            {t("triage.duplicate")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              snoozed ? void apply({ action: "UNSNOOZE" }) : setMode("snooze")
            }
          >
            <Clock />
            {snoozed ? t("triage.unsnooze") : t("triage.snooze")}
          </Button>
        </div>
      )}
      {failed && <p role="alert">{t("action_failed")}</p>}
    </div>
  );
}
