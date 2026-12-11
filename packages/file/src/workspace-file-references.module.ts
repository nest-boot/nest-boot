import { Module } from "@nestjs/common";

import { WorkspaceFileReferenceOwnerResolver } from "./resolvers/workspace-file-reference-owner.resolver.js";

/** Registers the shared resolver for GraphQL workspace file reference owners. */
@Module({ providers: [WorkspaceFileReferenceOwnerResolver] })
export class WorkspaceFileReferencesModule {}
