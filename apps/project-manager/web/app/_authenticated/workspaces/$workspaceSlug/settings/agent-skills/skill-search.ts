import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context.js";
import { skillSearchSchema } from "@/schemas/skill-search-schema.js";
import { useStoredResourceSearch } from "@/hooks/use-resource-navigation.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import type { z } from "zod";

export function useSkillSearch(search?: z.input<typeof skillSearchSchema>) {
  const user = useAuthUserContext();
  const workspace = useSelectedWorkspaceContext();
  return useStoredResourceSearch({
    key: [user.id, workspace.id, "agent-skills"],
    searchSchema: skillSearchSchema,
    search,
  });
}
