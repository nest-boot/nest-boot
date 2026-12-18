import { GraphQLModule, Query, Resolver } from "@nest-boot/graphql";
import {
  Injectable,
  Logger,
  type Provider,
  Scope,
  UseGuards,
} from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { Test } from "@nestjs/testing";

@Injectable()
class DenyGuard {
  canActivate() {
    return false;
  }
}

@Resolver()
class GuardedResolver {
  @UseGuards(DenyGuard)
  @Query(() => String)
  audit() {
    return "private";
  }
}

@Resolver()
class ReportResolver {
  @Query(() => String)
  report() {
    return "private";
  }
}

@Resolver()
class OtherResolver {
  @Query(() => String)
  report() {
    return "public";
  }
}

const init = async (providers: Provider[]) => {
  const module = await Test.createTestingModule({
    imports: [GraphQLModule.forRoot({ autoSchemaFile: true })],
    providers,
  }).compile();
  try {
    await module.init();
  } finally {
    await module.close();
  }
};

it.each([
  { provide: GuardedResolver, useValue: new GuardedResolver() },
  { provide: GuardedResolver, useFactory: () => new GuardedResolver() },
])(
  "rejects provider registrations that would silently drop class guards",
  async (provider) => {
    await expect(init([provider])).rejects.toThrow(
      /GuardedResolver.audit.*DenyGuard.*would never run/,
    );
  },
);

it("rejects a registration that would skip a request-scoped global guard", async () => {
  await expect(
    init([
      { provide: "REPORT", useValue: new ReportResolver() },
      { provide: APP_GUARD, useClass: DenyGuard, scope: Scope.REQUEST },
    ]),
  ).rejects.toThrow(/REPORT.*not an entry provider.*DenyGuard/);
});

it("reports unbindable request-scoped resolver factories during startup", async () => {
  await expect(
    init([
      {
        provide: ReportResolver,
        useFactory: () => new ReportResolver(),
        scope: Scope.REQUEST,
      },
    ]),
  ).rejects.toThrow(/ReportResolver.report.*useFactory/);
});

it("reports unrelated handlers competing for the same field", async () => {
  await expect(init([ReportResolver, OtherResolver])).rejects.toThrow(
    /Query.report.*ReportResolver.*OtherResolver/,
  );
});

@Resolver({ isAbstract: true })
abstract class BaseReports {
  @Query(() => String)
  details() {
    return "shared";
  }
}

@Resolver()
class PublicReports extends BaseReports {}

@Resolver()
class PrivateReports extends BaseReports {}

@Resolver()
class AdminReports extends PrivateReports {}

it("warns when siblings compete for a shared handler but accepts a single inheritance chain", async () => {
  const warn = vi
    .spyOn(Logger.prototype, "warn")
    .mockImplementation(() => undefined);
  try {
    await init([PrivateReports, AdminReports]);
    expect(warn).not.toHaveBeenCalledWith(
      expect.stringContaining("BaseReports is extended"),
    );
    await init([PrivateReports, PublicReports]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(
        /BaseReports is extended by both.*PrivateReports.*PublicReports/,
      ),
    );
  } finally {
    warn.mockRestore();
  }
});
