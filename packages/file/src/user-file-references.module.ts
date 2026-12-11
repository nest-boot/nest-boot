import { Module } from "@nestjs/common";

import { UserFileReferenceOwnerResolver } from "./resolvers/user-file-reference-owner.resolver.js";

/** Registers the shared resolver for GraphQL user file reference owners. */
@Module({ providers: [UserFileReferenceOwnerResolver] })
export class UserFileReferencesModule {}
