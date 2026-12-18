import {
  Args,
  Field,
  type FieldComplexityEstimatorArgs,
  GraphQLModule,
  ID,
  InputType,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from "@nest-boot/graphql";
import { type DynamicModule, type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";

import { Complexity } from "../src/decorators/index.js";

@InputType()
class SkillOwnerInput {
  @Field(() => String)
  type!: string;
}

@InputType()
class CreateSkillInput {
  @Field(() => SkillOwnerInput)
  owner!: SkillOwnerInput;
}

@InputType()
class CreateDetailedSkillInput {
  @Field(() => SkillOwnerInput)
  owner!: SkillOwnerInput;

  @Field(() => String)
  name!: string;
}

export const createSkillResolver = vi.fn(() => "skill-1");

@ObjectType()
class MutationDetails {
  @Field(() => String)
  message!: string;
}

@ObjectType()
class MutationPayload {
  @Field(() => String)
  status!: string;

  @Field(() => MutationDetails, { complexity: 2 })
  details!: MutationDetails;
}

@ObjectType()
class ReportSummary {
  static readonly complexity = 5;

  @Field(() => String, { complexity: 2 })
  title!: string;
}

@ObjectType()
class WeightedSummary {
  @Field(() => String, { complexity: 2 })
  title!: string;

  static complexity({
    args,
    childComplexity,
    resolved,
  }: FieldComplexityEstimatorArgs<WeightedSummary>): number | undefined {
    if (args.weighted === true) {
      return resolved
        ? (resolved.result?.title.length ?? 0)
        : 5 + childComplexity;
    }
  }
}

@Resolver()
class TestResolver {
  @Query(() => String)
  hello(): string {
    return "world";
  }

  @Query(() => String, {
    complexity: ({ args, childComplexity, resolved }) => {
      const weight = (args.weight as number | undefined) ?? 0;
      return resolved
        ? Math.min(weight, resolved.result?.length ?? 0)
        : weight + childComplexity;
    },
  })
  weighted(@Args("weight", { type: () => Int }) weight: number): string {
    return String(weight);
  }

  @Query(() => ReportSummary)
  reportSummary(): ReportSummary {
    return { title: "Summary" };
  }

  @Query(() => [ReportSummary])
  reportSummaries(): ReportSummary[] {
    return [this.reportSummary()];
  }

  @Query(() => WeightedSummary)
  weightedSummary(
    @Args("weighted", { type: () => Boolean }) _weighted: boolean,
  ): WeightedSummary {
    return { title: "abc" };
  }

  @Mutation(() => ReportSummary)
  refreshSummary(): ReportSummary {
    return this.reportSummary();
  }

  @Mutation(() => ReportSummary, { mutationComplexity: 4 })
  refreshSummaryWithCustomBase(): ReportSummary {
    return this.reportSummary();
  }

  @Mutation(() => WeightedSummary)
  refreshWeightedSummary(
    @Args("weighted", { type: () => Boolean }) weighted: boolean,
  ): WeightedSummary {
    return this.weightedSummary(weighted);
  }

  @Mutation(() => Boolean)
  updateStatus(): boolean {
    return true;
  }

  @Mutation(() => MutationPayload)
  updateRecord(): MutationPayload {
    return { status: "updated", details: { message: "saved" } };
  }

  @Mutation(() => Boolean, { complexity: 3 })
  updateWithExplicitCost(): boolean {
    return true;
  }

  @Mutation(() => Boolean, { mutationComplexity: 0, complexity: 3 })
  updateWithZeroBase(): boolean {
    return true;
  }

  @Mutation(() => Boolean, { complexity: 9 })
  @Complexity({ value: 2, multipliers: ["weight"] })
  updateWithDirective(
    @Args("weight", { type: () => Int }) _weight: number,
  ): boolean {
    return true;
  }

  @Mutation(() => Int, {
    complexity: ({ resolved }) => {
      if (!resolved) {
        return 7;
      }
      return typeof resolved.result === "number" ? resolved.result : 0;
    },
  })
  updateWithResolvedCost(): number {
    return 3;
  }

  @Mutation(() => ID)
  createSkill(
    @Args("input", { type: () => CreateSkillInput }) _input: CreateSkillInput,
  ): string {
    return createSkillResolver();
  }

  @Mutation(() => ID)
  createDetailedSkill(
    @Args("input", { type: () => CreateDetailedSkillInput })
    _input: CreateDetailedSkillInput,
  ): string {
    return createSkillResolver();
  }
}

/**
 * Starts an application with the shared cost and validation resolvers.
 * @param rateLimitModule - Optional GraphQL rate-limit module registration to test.
 * @returns Initialized test application.
 */
export async function createApp(
  rateLimitModule?: DynamicModule,
): Promise<INestApplication> {
  const imports: DynamicModule[] = [
    GraphQLModule.forRoot({
      autoSchemaFile: true,
      graphiql: false,
    }),
  ];
  if (rateLimitModule) {
    imports.push(rateLimitModule);
  }
  const moduleRef = await Test.createTestingModule({
    imports,
    providers: [TestResolver],
  }).compile();
  const app = moduleRef.createNestApplication();
  try {
    await app.init();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
