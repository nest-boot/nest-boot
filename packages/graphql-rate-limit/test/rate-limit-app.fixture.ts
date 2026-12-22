import {
  Args,
  Field,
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

@InputType()
class SkillOwnerInput {
  @Field(() => String)
  type!: string;
}

@InputType()
class SkillCreateInput {
  @Field(() => SkillOwnerInput)
  owner!: SkillOwnerInput;
}

@InputType()
class DetailedSkillCreateInput {
  @Field(() => SkillOwnerInput)
  owner!: SkillOwnerInput;

  @Field(() => String)
  name!: string;
}

export const skillCreateResolver = vi.fn(() => "skill-1");

@ObjectType()
class MutationDetails {
  @Field(() => String)
  message!: string;
}

@ObjectType()
class MutationPayload {
  @Field(() => String)
  status!: string;

  @Field(() => MutationDetails, { cost: 2 })
  details!: MutationDetails;
}

@ObjectType({ cost: 5 })
class ReportSummary {
  @Field(() => String, { cost: 2 })
  title!: string;
}

@ObjectType()
class WeightedSummary {
  @Field(() => String, { cost: 2 })
  title!: string;
}

@ObjectType({ cost: -2 })
class InvalidSummary {
  @Field(() => String, { cost: 3 })
  title!: string;
}

export const invalidSummaryResolver = vi.fn(() => ({ title: "Invalid" }));

@Resolver()
class TestResolver {
  @Query(() => InvalidSummary)
  invalidSummary() {
    return invalidSummaryResolver();
  }

  @Query(() => String)
  hello(): string {
    return "world";
  }

  @Query(() => String, {
    cost: ({ weight }: { weight: number }) => weight,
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

  @Query(() => WeightedSummary, {
    cost: ({ weighted }: { weighted: boolean }) => (weighted ? 5 : 1),
  })
  weightedSummary(
    @Args("weighted", { type: () => Boolean }) _weighted: boolean,
  ): WeightedSummary {
    return { title: "abc" };
  }

  @Mutation(() => ReportSummary)
  refreshSummary(): ReportSummary {
    return this.reportSummary();
  }

  @Mutation(() => WeightedSummary, {
    cost: ({ weighted }: { weighted: boolean }) => (weighted ? 5 : 0),
  })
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

  @Mutation(() => Boolean, { cost: 3 })
  updateWithExplicitCost(): boolean {
    return true;
  }

  @Mutation(() => ReportSummary, { cost: 0 })
  refreshWithoutResultCost(): ReportSummary {
    return this.reportSummary();
  }

  @Mutation(() => Boolean, {
    cost: ({ weight }: { weight: number }) => 2 * weight,
  })
  updateWithWeight(
    @Args("weight", { type: () => Int }) _weight: number,
  ): boolean {
    return true;
  }

  @Mutation(() => ID)
  skillCreate(
    @Args("input", { type: () => SkillCreateInput }) _input: SkillCreateInput,
  ): string {
    return skillCreateResolver();
  }

  @Mutation(() => ID)
  detailedSkillCreate(
    @Args("input", { type: () => DetailedSkillCreateInput })
    _input: DetailedSkillCreateInput,
  ): string {
    return skillCreateResolver();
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
  let app: INestApplication | undefined;
  try {
    app = moduleRef.createNestApplication();
    await app.init();
    return app;
  } catch (error) {
    await (app ?? moduleRef).close();
    throw error;
  }
}
