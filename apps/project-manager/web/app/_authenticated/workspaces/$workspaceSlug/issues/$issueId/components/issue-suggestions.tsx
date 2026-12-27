import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Link } from "@/components/link";
import { QueryReadError } from "@/components/query-feedback.js";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { toast } from "@/components/thread-ui/toast";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { graphql } from "@/gql";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { workspaceRequest } from "../../../components/workspace-form";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context";
import { useSuggestionTypeLabels } from "../../components/use-suggestion-type-labels";
import { assignedLabelsQuery } from "./issue-labels";
import { issueRelationsQuery } from "./issue-relations";
import type { IssueSuggestionType, IssueSuggestionsQuery } from "@/gql/graphql";

export const issueSuggestionsQuery = graphql(`
  query IssueSuggestions($issueId: ID!) {
    issue(id: $issueId) {
      id
      suggestions(first: 20) {
        enabledTypes
        autoApplyTypes
        edges {
          node {
            id
            type
            score
            suggestedAssignee {
              id
              name
            }
            suggestedProject {
              id
              name
            }
            suggestedLabel {
              id
              name
            }
            suggestedIssue {
              id
              number
              title
            }
            reasons {
              text
              references {
                id
                type
                label
                title
              }
            }
          }
        }
      }
    }
  }
`);
const generateMutation = graphql(`
  mutation IssueSuggestionsGenerate($issueId: ID!) {
    issueSuggestionsGenerate(issueId: $issueId) {
      autoApplied {
        id
        type
        suggestedAssignee {
          id
          name
        }
        suggestedProject {
          id
          name
        }
        suggestedLabel {
          id
          name
        }
        suggestedIssue {
          id
          number
          title
        }
      }
    }
  }
`);
const acceptMutation = graphql(`
  mutation IssueSuggestionAccept($id: ID!) {
    issueSuggestionAccept(id: $id) {
      id
      status
    }
  }
`);
const dismissMutation = graphql(`
  mutation IssueSuggestionDismiss($id: ID!, $dismissalReason: String) {
    issueSuggestionDismiss(id: $id, dismissalReason: $dismissalReason) {
      id
      status
    }
  }
`);

type Suggestion =
  IssueSuggestionsQuery["issue"]["suggestions"]["edges"][number]["node"];

function Target({
  suggestion,
}: {
  suggestion: Omit<Suggestion, "score" | "reasons">;
}) {
  const { slug } = useSelectedWorkspaceContext();
  const { t } = useTranslation("issue");
  const {
    suggestedIssue: issue,
    suggestedAssignee: member,
    suggestedProject: project,
    suggestedLabel: label,
  } = suggestion;
  switch (suggestion.type) {
    case "ASSIGNEE":
      return t("suggestion.assignee", { name: member?.name });
    case "LABEL":
      return t("suggestion.label", { name: label?.name });
    case "PROJECT":
      return (
        project && (
          <Link
            className="underline"
            to="/workspaces/$workspaceSlug/projects/$projectId"
            params={{ workspaceSlug: slug, projectId: project.id }}
          >
            {t("suggestion.project", { name: project.name })}
          </Link>
        )
      );
    case "RELATED_ISSUE":
    case "SIMILAR_ISSUE":
      return (
        issue && (
          <>
            {suggestion.type === "SIMILAR_ISSUE"
              ? t("suggestion.similar")
              : t("suggestion.related")}{" "}
            <Link
              className="underline"
              to="/workspaces/$workspaceSlug/issues/$issueId"
              params={{ workspaceSlug: slug, issueId: issue.id }}
            >
              #{issue.number} · {issue.title}
            </Link>
          </>
        )
      );
  }
}

function Evidence({ reasons }: { reasons: Suggestion["reasons"] }) {
  const { slug } = useSelectedWorkspaceContext();
  return reasons.map((reason) => (
    <p key={reason.text} className="text-muted-foreground text-sm">
      {reason.text}
      {reason.references.map((ref) => (
        <span className="ms-2" key={ref.type + ref.id}>
          {ref.type === "ISSUE" ? (
            <Link
              className="underline"
              to="/workspaces/$workspaceSlug/issues/$issueId"
              params={{ workspaceSlug: slug, issueId: ref.id }}
            >
              {ref.label} · {ref.title}
            </Link>
          ) : ref.type === "PROJECT" ? (
            <Link
              className="underline"
              to="/workspaces/$workspaceSlug/projects/$projectId"
              params={{ workspaceSlug: slug, projectId: ref.id }}
            >
              {ref.label}
            </Link>
          ) : (
            ref.label
          )}
        </span>
      ))}
    </p>
  ));
}

export function IssueSuggestions({
  issueId,
  number,
  editable,
  onApplied,
}: {
  issueId: string;
  number: number;
  editable: boolean;
  onApplied: () => Promise<void>;
}) {
  const { slug } = useSelectedWorkspaceContext();
  const { t, i18n } = useTranslation("issue");
  const labels = useSuggestionTypeLabels();
  const client = useApolloClient();
  const context = workspaceRequest(slug);
  const { data, error, loading, refetch } = useQuery(issueSuggestionsQuery, {
    variables: { issueId },
    context,
    fetchPolicy: "no-cache",
  });
  const [generate, { loading: generating, data: generated }] = useMutation(
    generateMutation,
    {
      context,
    },
  );
  const [accept] = useMutation(acceptMutation, { context });
  const [dismiss] = useMutation(dismissMutation, { context });
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [review, setReview] = useState<{
    id: string;
    action: "duplicate" | "dismiss";
  }>();
  const [feedback, setFeedback] = useState("");
  const suggestions = data?.issue.suggestions;
  const rows = suggestions?.edges ?? [];
  const automatic = suggestions?.autoApplyTypes ?? [];
  const appliedRows = generated?.issueSuggestionsGenerate.autoApplied ?? [];

  async function save(write: () => Promise<Array<IssueSuggestionType>>) {
    setPending(true);
    setFailed(false);
    try {
      const applied = await write();
      setReview(undefined);
      setFeedback("");
      await refreshAfterMutation(async () => {
        const updates: Array<Promise<unknown>> = [refetch()];
        if (applied.length) {
          updates.push(onApplied());
          if (applied.includes("LABEL"))
            updates.push(
              client.refetchQueries({ include: [assignedLabelsQuery] }),
            );
          if (
            applied.includes("RELATED_ISSUE") ||
            applied.includes("SIMILAR_ISSUE")
          )
            updates.push(
              client.refetchQueries({ include: [issueRelationsQuery] }),
            );
        }
        await Promise.all(updates);
      });
    } catch {
      setFailed(true);
      const latest = await refetch().catch(() => undefined);
      if (
        latest &&
        review &&
        !latest.data?.issue.suggestions.edges.some(
          ({ node }) => node.id === review.id,
        )
      ) {
        setReview(undefined);
        setFeedback("");
      }
    } finally {
      setPending(false);
    }
  }
  if ((!editable && !rows.length) || suggestions?.enabledTypes.length === 0)
    return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("suggestion.title")}</h2>
        </CardTitle>
        {editable && (
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              loading={generating}
              disabled={pending || loading || !!error || !!review}
              onClick={() =>
                void save(async () => {
                  const result = await generate({ variables: { issueId } });
                  const applied =
                    result.data?.issueSuggestionsGenerate.autoApplied ?? [];
                  const original = applied.find(
                    (row) => row.type === "SIMILAR_ISSUE",
                  )?.suggestedIssue;
                  if (original) {
                    toast.add({
                      type: "success",
                      title: t("suggestion.duplicate_applied", {
                        source: number,
                        target: original.number,
                      }),
                    });
                  }
                  return applied.map((row) => row.type);
                })
              }
            >
              {automatic.length
                ? t("suggestion.generate_apply")
                : rows.length
                  ? t("suggestion.regenerate")
                  : t("suggestion.generate")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {editable && automatic.length > 0 && (
            <p className="text-muted-foreground text-sm">
              {t("suggestion.auto_hint", {
                types: new Intl.ListFormat(i18n.resolvedLanguage).format(
                  automatic.map((type) => labels[type]),
                ),
              })}
            </p>
          )}
          {editable && automatic.includes("SIMILAR_ISSUE") && (
            <p className="text-muted-foreground text-sm">
              {t("suggestion.duplicate_hint")}
            </p>
          )}
          {appliedRows.length > 0 && (
            <div role="status" className="text-sm">
              <p className="font-medium">{t("suggestion.applied")}</p>
              <ul>
                {appliedRows.map((row) => (
                  <li className="wrap-anywhere" key={row.id}>
                    <Target suggestion={row} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {error ? (
            <QueryReadError retry={refetch} />
          ) : loading ? (
            <p role="status">{t("common:query.loading")}</p>
          ) : !rows.length ? (
            appliedRows.length || (!generated && automatic.length) ? null : (
              <p className="text-muted-foreground text-sm">
                {generated ? t("suggestion.empty") : t("suggestion.hint")}
              </p>
            )
          ) : (
            <ul className="divide-y">
              {rows.map(({ node }) => {
                const active =
                  review?.id === node.id ? review.action : undefined;
                const duplicate = node.type === "SIMILAR_ISSUE";
                return (
                  <li className="space-y-2 py-3 wrap-anywhere" key={node.id}>
                    <div className="text-sm font-medium">
                      <Target suggestion={node} />{" "}
                      <span className="text-muted-foreground text-xs">
                        {t("suggestion.score", { score: node.score })}
                      </span>
                    </div>
                    <Evidence reasons={node.reasons} />
                    {editable && (
                      <div className="space-y-2">
                        {active === "duplicate" && (
                          <div className="text-sm">
                            <p>
                              {t("suggestion.confirm", {
                                source: number,
                                target: node.suggestedIssue?.number,
                              })}
                            </p>
                            <p>{t("triage.transfer_attachments")}</p>
                          </div>
                        )}
                        {active === "dismiss" && (
                          <Input
                            label={t("suggestion.feedback")}
                            disabled={pending}
                            value={feedback}
                            onChange={(event) =>
                              setFeedback(event.target.value)
                            }
                          />
                        )}
                        <div className="flex flex-wrap gap-2">
                          {active !== "dismiss" && (
                            <Button
                              size="sm"
                              disabled={pending || (!!review && !active)}
                              onClick={() => {
                                if (duplicate && !active) {
                                  setReview({
                                    id: node.id,
                                    action: "duplicate",
                                  });
                                  return;
                                }
                                void save(async () => {
                                  await accept({ variables: { id: node.id } });
                                  return [node.type];
                                });
                              }}
                            >
                              {duplicate
                                ? active
                                  ? t("triage.duplicate")
                                  : t("suggestion.review")
                                : t("suggestion.apply")}
                            </Button>
                          )}
                          {active !== "duplicate" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={pending || (!!review && !active)}
                              onClick={() => {
                                if (!active) {
                                  setReview({ id: node.id, action: "dismiss" });
                                  return;
                                }
                                void save(async () => {
                                  await dismiss({
                                    variables: {
                                      id: node.id,
                                      dismissalReason: feedback.trim() || null,
                                    },
                                  });
                                  return [];
                                });
                              }}
                            >
                              {active
                                ? t("suggestion.confirm_dismiss")
                                : t("suggestion.dismiss")}
                            </Button>
                          )}
                          {active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={pending}
                              onClick={() => {
                                setReview(undefined);
                                setFeedback("");
                              }}
                            >
                              {t("common:action.cancel")}
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {failed && <p role="alert">{t("suggestion.failed")}</p>}
        </div>
      </CardContent>
    </Card>
  );
}
