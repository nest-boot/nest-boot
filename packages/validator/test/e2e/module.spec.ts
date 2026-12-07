import type { Server } from "node:http";

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  type INestApplication,
  Injectable,
  Module,
  Post,
  Query,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { z } from "zod";

import { ValidatorModule, ZodField } from "../../src/index.js";

class CreateUserDto {
  @ZodField(z.email())
  email!: string;

  @ZodField((zod) => zod.string().trim().min(1))
  name!: string;
}

class PageQueryDto {
  @ZodField((zod) => zod.coerce.number().int().positive())
  page!: number;
}

class PlainPayloadDto {
  untouched?: boolean;
}

let transformCalls = 0;

class CountedDto {
  @ZodField((zod) =>
    zod.string().transform((val) => {
      transformCalls += 1;
      return val.toUpperCase();
    }),
  )
  code!: string;
}

@Controller("users")
class UsersController {
  @Post()
  create(@Body() body: CreateUserDto): CreateUserDto {
    return body;
  }

  @Get()
  list(@Query() query: PageQueryDto): PageQueryDto {
    return query;
  }

  @Post("plain")
  plain(@Body() body: PlainPayloadDto): PlainPayloadDto {
    return body;
  }

  @Post("counted")
  counted(@Body() body: CountedDto): CountedDto {
    return body;
  }
}

@Module({
  imports: [ValidatorModule],
  controllers: [UsersController],
})
class FeatureUsersModule {}

@Injectable()
class ErrorPrefixProvider {
  readonly prefix = "Async validation error";
}

@Module({
  providers: [ErrorPrefixProvider],
  exports: [ErrorPrefixProvider],
})
class ErrorConfigModule {}

describe("ValidatorModule HTTP APP_PIPE", () => {
  const apps: INestApplication[] = [];

  afterEach(async () => {
    transformCalls = 0;
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  /**
   * Boots an HTTP test application with the given root imports.
   * @param imports - Root module imports
   * @param controllers - Optional root controllers
   * @returns Initialized Nest HTTP application
   */
  async function createApp(
    imports: NonNullable<
      Parameters<typeof Test.createTestingModule>[0]["imports"]
    >,
    controllers: NonNullable<
      Parameters<typeof Test.createTestingModule>[0]["controllers"]
    > = [UsersController],
  ): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({
      imports,
      controllers,
    }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    apps.push(app);
    return app;
  }

  it("validates decorated DTOs, passes plain payloads through, and sanitizes default errors", async () => {
    const app = await createApp([ValidatorModule]);
    const server = app.getHttpServer() as Server;

    const created = await request(server)
      .post("/users")
      .send({ email: "user@example.com", name: "  Alice  ", extra: "ignored" })
      .expect(201);
    expect(created.body).toEqual({
      email: "user@example.com",
      name: "Alice",
    });

    const listed = await request(server).get("/users?page=3").expect(200);
    expect(listed.body).toEqual({ page: 3 });

    const plain = await request(server)
      .post("/users/plain")
      .send({ untouched: true })
      .expect(201);
    expect(plain.body).toEqual({ untouched: true });

    const invalid = await request(server)
      .post("/users")
      .send({ email: "secret-invalid", name: "Alice" })
      .expect(400);
    expect(invalid.body).toEqual({
      statusCode: 400,
      message: "Validation failed",
      error: "Bad Request",
      validationErrors: [
        {
          code: "invalid_format",
          field: ["email"],
          message: "Invalid email address",
        },
      ],
    });
    expect(JSON.stringify(invalid.body)).not.toContain("secret-invalid");
  });

  it("deduplicates APP_PIPE when feature modules import ValidatorModule alongside forRoot() or forRootAsync()", async () => {
    const syncApp = await createApp(
      [
        FeatureUsersModule,
        ValidatorModule.forRoot({
          createValidationException: (error, metadata) =>
            new UnprocessableEntityException({
              target: metadata.type,
              issueCount: error.issues.length,
            }),
        }),
      ],
      [],
    );
    const syncServer = syncApp.getHttpServer() as Server;

    const ok = await request(syncServer)
      .post("/users/counted")
      .send({ code: "abc" })
      .expect(201);
    expect(ok.body).toEqual({ code: "ABC" });
    expect(transformCalls).toBe(1);

    const syncInvalid = await request(syncServer)
      .post("/users")
      .send({ email: "invalid", name: "" })
      .expect(422);
    expect(syncInvalid.body).toEqual({
      target: "body",
      issueCount: 2,
    });

    const asyncApp = await createApp([
      ValidatorModule.forRootAsync({
        imports: [ErrorConfigModule],
        inject: [ErrorPrefixProvider],
        useFactory: async (config: ErrorPrefixProvider) =>
          await Promise.resolve({
            createValidationException: () =>
              new BadRequestException(config.prefix),
          }),
      }),
    ]);
    const asyncInvalid = await request(asyncApp.getHttpServer() as Server)
      .post("/users")
      .send({ email: "invalid", name: "Alice" })
      .expect(400);
    expect(asyncInvalid.body).toMatchObject({
      statusCode: 400,
      message: "Async validation error",
    });
  });
});
