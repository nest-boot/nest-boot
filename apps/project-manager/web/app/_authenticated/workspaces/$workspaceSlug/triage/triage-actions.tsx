import { useMutation } from "@apollo/client/react";
import { Check, Clock, Copy, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { Select } from "@/components/thread-ui/select/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { graphql } from "@/gql/index.js";
import {
  unsetPriority,
  usePriorityOptions,
} from "../hooks/use-priority-options.js";
import { workspaceRequest } from "../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { IssueRelationForm } from "../issues/$issueId/components/issue-relation-form.js";
import type { IssueTriageInput } from "@/gql/graphql.js";

const issueTriageMutation = graphql(`
  mutation IssueTriage($id: ID!, $input: IssueTriageInput!) {
    issueTriage(id: $id, input: $input) {
      id
    }
  }
`);

export function TriageActions({
  issueNumber,
  issueId,
  needsPriority,
  snoozed,
  refresh,
}: {
  issueId: string;
  issueNumber: number;
  needsPriority: boolean;
  snoozed: boolean;
  refresh: () => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const workspace = useSelectedWorkspaceContext();
  const [mode, setMode] = useState<"duplicate" | "snooze" | "accept" | null>(
    null,
  );
  const priority = usePriorityOptions();
  const [chosen, setChosen] = useState<string | null>(null);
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
        <IssueRelationForm
          issueNumber={issueNumber}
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
          onSaved={() => refreshAfterMutation(refresh, { retryInPage: true })}
          onCancel={() => setMode(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {mode === "accept" ? (
        <div className="flex flex-wrap items-end gap-2">
          <Select<string>
            label={priority.label}
            items={priority.options.filter(
              ({ value }) => value !== unsetPriority,
            )}
            value={chosen}
            onValueChange={setChosen}
            disabled={pending}
          />
          <Button
            size="sm"
            disabled={pending || chosen == null}
            onClick={() =>
              void apply({ action: "ACCEPT", priority: Number(chosen) })
            }
          >
            {t("triage.accept")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setMode(null);
              setChosen(null);
              setFailed(false);
            }}
          >
            {t("common:action.cancel")}
          </Button>
        </div>
      ) : mode === "snooze" ? (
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
            onClick={() =>
              needsPriority
                ? setMode("accept")
                : void apply({ action: "ACCEPT" })
            }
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
