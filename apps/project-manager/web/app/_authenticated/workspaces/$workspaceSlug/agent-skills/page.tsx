import { useMutation, useQuery } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineEditor } from "@/components/form/inline-editor.js";
import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { ListReadError, QueryLoading } from "@/components/query-feedback.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { Textarea } from "@/components/thread-ui/textarea";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  Field,
  FieldLabel,
  FieldSet,
} from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { ConnectionNavigation } from "../components/connection-navigation";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "../components/workspace-form";
import { useAuthWorkspaceMemberContext } from "../contexts/auth-workspace-member-context";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import type { WorkspaceAgentSkillsListQuery } from "@/gql/graphql";

const skillsQuery = graphql(`
  query WorkspaceAgentSkillsList($after: String) {
    agentSkills(first: 20, after: $after) {
      edges {
        node {
          id
          name
          title
          description
          instructions
          member {
            id
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);
const agentSkillCreateMutation = graphql(`
  mutation AgentSkillCreate($input: AgentSkillCreateInput!) {
    agentSkillCreate(input: $input) {
      id
    }
  }
`);
const agentSkillUpdateMutation = graphql(`
  mutation AgentSkillUpdate($id: ID!, $input: AgentSkillUpdateInput!) {
    agentSkillUpdate(id: $id, input: $input) {
      id
    }
  }
`);
const agentSkillDeleteMutation = graphql(`
  mutation AgentSkillDelete($id: ID!) {
    agentSkillDelete(id: $id)
  }
`);
type Skill =
  WorkspaceAgentSkillsListQuery["agentSkills"]["edges"][number]["node"];

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/agent-skills/",
)({
  component: SkillsPage,
});

function SkillsPage() {
  const { t } = useTranslation("agent");
  const ability = useAbility();
  const workspace = useSelectedWorkspaceContext();
  if (!ability.can("read", "AgentSkill"))
    return (
      <Page title={t("skills.title")}>
        <p>{t("skills.read_denied")}</p>
      </Page>
    );
  return <WorkspaceSkills key={workspace.id} />;
}

function WorkspaceSkills() {
  const { t } = useTranslation(["agent", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const member = useAuthWorkspaceMemberContext();
  const ability = useAbility();
  const canShare = ability.can("manage", "AgentSkill");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [editing, setEditing] = useState<Skill | null>();
  const [removeFailed, setRemoveFailed] = useState(false);
  const context = workspaceRequest(workspace.slug);
  const { data, loading, error, refetch } = useQuery(skillsQuery, {
    variables: { after: cursors.at(-1) },
    context,
    fetchPolicy: "no-cache",
  });
  const [agentSkillDelete, { loading: removing }] = useMutation(
    agentSkillDeleteMutation,
    { context },
  );

  async function refresh() {
    setCursors([null]);
    await refreshAfterMutation(() => refetch({ after: null }), {
      retryInPage: true,
    });
  }

  async function removeSkill(skill: Skill) {
    const confirmed = await alertDialog({
      title: t("skills.delete_title", { title: skill.title }),
      confirmText: t("common:action.delete"),
      cancelText: t("common:action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setRemoveFailed(false);
    try {
      await agentSkillDelete({ variables: { id: skill.id } });
      setEditing(undefined);
      await refresh();
    } catch {
      setRemoveFailed(true);
    }
  }

  return (
    <Page
      title={t("skills.title")}
      primaryAction={
        ability.can("create", "AgentSkill") && editing === undefined
          ? {
              label: t("common:action.create"),
              disabled: removing,
              onAction: () => setEditing(null),
            }
          : undefined
      }
    >
      <PageLayout>
        <PageLayoutSection>
          {editing !== undefined && (
            <SkillForm
              key={editing?.id ?? "new"}
              skill={editing}
              canShare={canShare}
              close={() => setEditing(undefined)}
              saved={async () => {
                setEditing(undefined);
                await refresh();
              }}
            />
          )}
          <Card>
            <CardContent>
              <div className="space-y-3">
                {loading && <QueryLoading />}
                {error && <ListReadError error={error} retry={refetch} />}
                {removeFailed && (
                  <p role="alert">{t("skills.delete_failed")}</p>
                )}
                {data && (
                  <>
                    {data.agentSkills.edges.length === 0 && (
                      <Empty title={t("skills.empty")} />
                    )}
                    <ul className="divide-y empty:hidden">
                      {data.agentSkills.edges.map(({ node }) => {
                        const canManage = node.member
                          ? node.member.id === member.id
                          : canShare;
                        return (
                          <li
                            key={node.id}
                            className="flex flex-wrap items-start justify-between gap-3 p-3"
                          >
                            <details className="min-w-0 flex-1 space-y-2">
                              <summary className="cursor-pointer">
                                {node.title}{" "}
                                <span className="text-muted-foreground text-sm">
                                  ·{" "}
                                  {node.member
                                    ? t("skills.personal")
                                    : t("skills.shared")}
                                </span>
                              </summary>
                              <p className="text-muted-foreground text-sm wrap-anywhere">
                                {node.name} · {node.description}
                              </p>
                              <p className="text-sm wrap-anywhere whitespace-pre-wrap">
                                {node.instructions}
                              </p>
                            </details>
                            <div className="flex gap-1">
                              {canManage &&
                                ability.can("update", "AgentSkill") && (
                                  <Button
                                    variant="ghost"
                                    disabled={editing !== undefined || removing}
                                    onClick={() => setEditing(node)}
                                  >
                                    {t("common:action.edit")}
                                  </Button>
                                )}
                              {canManage &&
                                ability.can("delete", "AgentSkill") && (
                                  <Button
                                    variant="ghost"
                                    disabled={removing || editing !== undefined}
                                    onClick={() => void removeSkill(node)}
                                  >
                                    {t("common:action.delete")}
                                  </Button>
                                )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    <ConnectionNavigation
                      cursors={cursors}
                      setCursors={setCursors}
                      pageInfo={data.agentSkills.pageInfo}
                    />
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}

function SkillForm({
  skill,
  canShare,
  close,
  saved,
}: {
  skill: Skill | null;
  canShare: boolean;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const { t } = useTranslation(["agent", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [agentSkillCreate] = useMutation(agentSkillCreateMutation, { context });
  const [agentSkillUpdate] = useMutation(agentSkillUpdateMutation, { context });
  const { pending, failed, submit } = useFormRequest();
  const wasShared = !!skill && !skill.member;
  const [shared, setShared] = useState(wasShared);
  return (
    <InlineEditor
      pending={pending}
      dirty={shared !== wasShared}
      className="max-w-xl"
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const input = {
            name: formValue(data, "name"),
            title: formValue(data, "title"),
            description: formValue(data, "description"),
            instructions: formValue(data, "instructions"),
          };
          if (skill) {
            await agentSkillUpdate({
              variables: {
                id: skill.id,
                input: {
                  ...input,
                  ...(canShare && shared !== wasShared && { shared }),
                },
              },
            });
          } else {
            await agentSkillCreate({
              variables: { input: { ...input, shared } },
            });
          }
          await saved();
        })
      }
    >
      <Card>
        <CardContent>
          <FieldSet disabled={pending}>
            <FormLayout>
              <FormLayoutItem span="1/2">
                <Input
                  name="title"
                  label={t("skills.display_title")}
                  defaultValue={skill?.title}
                  maxLength={240}
                  required
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <Input
                  name="name"
                  label={t("skills.name")}
                  description={t("skills.name_hint")}
                  defaultValue={skill?.name}
                  maxLength={64}
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  required
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Textarea
                  name="description"
                  label={t("common:field.description")}
                  defaultValue={skill?.description}
                  maxLength={1024}
                  required
                />
              </FormLayoutItem>
              <FormLayoutItem>
                <Textarea
                  name="instructions"
                  label={t("skills.instructions")}
                  defaultValue={skill?.instructions}
                  maxLength={20000}
                  required
                />
              </FormLayoutItem>
              {canShare && (
                <FormLayoutItem>
                  <Field orientation="horizontal">
                    <Checkbox
                      id="skill-shared"
                      checked={shared}
                      onCheckedChange={setShared}
                    />
                    <FieldLabel htmlFor="skill-shared">
                      {t("skills.share")}
                    </FieldLabel>
                  </Field>
                </FormLayoutItem>
              )}
            </FormLayout>
            {failed && <p role="alert">{t("skills.save_failed")}</p>}
          </FieldSet>
        </CardContent>
        <CardFooter>
          <div className="flex gap-2">
            <Button type="submit" loading={pending}>
              {t(skill ? "common:action.save" : "common:action.create")}
            </Button>
            <Button
              type="button"
              disabled={pending}
              variant="outline"
              onClick={close}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </InlineEditor>
  );
}
