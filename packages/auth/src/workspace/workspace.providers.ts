import type { Provider } from "@nestjs/common";

import { featureResolverProviders } from "../common/utils/feature-resolver-providers.util.js";
import { UserWorkspaceResolver } from "./resolvers/user-workspace.resolver.js";
import { WorkspaceResolver } from "./resolvers/workspace.resolver.js";
import { WorkspaceInvitationResolver } from "./resolvers/workspace-invitation.resolver.js";
import { WorkspaceMemberResolver } from "./resolvers/workspace-member.resolver.js";

/** Workspace identity APIs remain independent of optional credential APIs. */
export const workspaceProviders: Provider[] = [
  ...featureResolverProviders(WorkspaceResolver, "workspace"),
  ...featureResolverProviders(WorkspaceMemberResolver, "workspace"),
  ...featureResolverProviders(WorkspaceInvitationResolver, "workspace"),
  ...featureResolverProviders(UserWorkspaceResolver, "workspace"),
];
