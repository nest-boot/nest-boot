import {
  ConfigurableModuleBuilder,
  IS_PUBLIC_KEY,
  Public,
} from "@nest-boot/common";
import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Module,
  Scope,
  UseGuards,
} from "@nestjs/common";
import { APP_GUARD, ContextIdFactory, Reflector } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import { graphql } from "graphql";

import {
  createDynamicResolver,
  Field,
  GraphQLModule,
  GraphQLSchemaHost,
  ObjectType,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from "../../src/index.js";

@ObjectType()
class Widget {
  @Field(() => String)
  name!: string;
}

@Injectable()
class RequireHeaderGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    const req = context.getArgByIndex<{ req?: { allowed?: boolean } }>(2)?.req;
    return req?.allowed === true;
  }
}

@Resolver(() => Widget)
@Injectable({ scope: Scope.REQUEST })
class WidgetResolver {
  @Query(() => Widget)
  widget(): Widget {
    return { name: "sprocket" };
  }

  @ResolveField(() => String)
  label(@Parent() widget: Widget): string {
    return widget.name.toUpperCase();
  }
}

const { ConfigurableModuleClass } = new ConfigurableModuleBuilder<
  Record<string, never>
>()
  .setClassMethodName("forRoot")
  .setExtras<{ decorators?: readonly ClassDecorator[] }>(
    { decorators: undefined },
    (definition, { decorators }) => ({
      ...definition,
      providers: [
        ...(definition.providers ?? []),
        {
          provide: WidgetResolver,
          useClass: createDynamicResolver(WidgetResolver, decorators),
        },
      ],
      exports: [...(definition.exports ?? []), WidgetResolver],
    }),
  )
  .build();

@Module({})
class WidgetModule extends ConfigurableModuleClass {}

describe("createDynamicResolver - e2e", () => {
  it("isolates resolver decorators across apps and executes request-scoped APP_GUARD", async () => {
    const guardedHandlers: string[] = [];

    const boot = async (decorators: ClassDecorator[]) => {
      const moduleRef = await Test.createTestingModule({
        imports: [
          WidgetModule.forRootAsync({
            decorators,
            useFactory: () => ({}),
          }),
          GraphQLModule.forRoot({ autoSchemaFile: true, graphiql: false }),
        ],
        providers: [
          {
            provide: APP_GUARD,
            scope: Scope.REQUEST,
            useFactory: () => ({
              canActivate(context: ExecutionContext) {
                guardedHandlers.push(context.getHandler().name);
                return true;
              },
            }),
          },
        ],
      }).compile();
      const app = moduleRef.createNestApplication();
      await app.init();
      return app;
    };

    const [protectedApp, publicApp] = await Promise.all([
      boot([UseGuards(RequireHeaderGuard)]),
      boot([Public(), UseGuards(RequireHeaderGuard)]),
    ]);

    try {
      const first = await protectedApp.resolve(
        WidgetResolver,
        ContextIdFactory.create(),
      );
      const second = await protectedApp.resolve(
        WidgetResolver,
        ContextIdFactory.create(),
      );
      expect(first).not.toBe(second);

      const denied = await graphql({
        schema: protectedApp.get(GraphQLSchemaHost).schema,
        contextValue: { req: { allowed: false } },
        source: "{ widget { name label } }",
      });
      expect(denied.errors?.[0]?.message).toBe("Forbidden resource");

      const allowed = await graphql({
        schema: protectedApp.get(GraphQLSchemaHost).schema,
        contextValue: { req: { allowed: true } },
        source: "{ widget { name label } }",
      });
      expect(allowed).toEqual({
        data: { widget: { name: "sprocket", label: "SPROCKET" } },
      });

      const publicResult = await graphql({
        schema: publicApp.get(GraphQLSchemaHost).schema,
        contextValue: { req: { allowed: false } },
        source: "{ widget { name label } }",
      });
      expect(publicResult).toEqual({
        data: { widget: { name: "sprocket", label: "SPROCKET" } },
      });

      expect(guardedHandlers).toEqual(["widget", "widget", "widget"]);
    } finally {
      await Promise.all([protectedApp.close(), publicApp.close()]);
    }
  });
});
