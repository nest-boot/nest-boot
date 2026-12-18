import type { Request, Response } from "express";
import type { YogaInitialContext } from "graphql-yoga";

/** Express request and Yoga execution context shared by application plugins. */
export type GraphQLContext = YogaInitialContext & {
  req: Request;
  res: Response;
};
