import { Public } from "@nest-boot/common";
import { GraphQLModule, Query, Resolver } from "@nest-boot/graphql";
import { type INestApplication, Module } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";

import { FileModule } from "../../src/file.module.js";
import { FileTestModule } from "../fixtures/file-test.module.js";

@Resolver()
class TestResolver {
  @Query(() => String)
  test(): string {
    return "ok";
  }
}

@Module({
  imports: [
    FileModule.forRoot({
      s3: {
        accessKeyId: "access-key",
        bucket: "test-bucket",
        endpointUrl: "http://localhost:9000",
        forcePathStyle: true,
        region: "us-east-1",
        secretAccessKey: "secret-key",
      },
      upload: {
        decorators: [Public()],
        limits: [{ fileSize: 1024, mimeTypes: ["image/*"] }],
      },
    }),
    GraphQLModule.forRoot({
      autoSchemaFile: true,
      graphiql: false,
      path: "/graphql",
    }),
  ],
  providers: [TestResolver],
})
class AppModule {}

interface TemporaryFileUploadResponse {
  data?: {
    createTemporaryFileUploads: {
      __typename: string;
      url: string;
      resourceUrl: string;
      fields: { name: string; value: string }[];
    }[];
  };
  errors?: { message: string }[];
}

describe("Storage GraphQL uploads", () => {
  let app: INestApplication;

  afterEach(async () => {
    await app?.close();
  });

  it("creates temporary file upload URLs through a real GraphQL request", async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [FileTestModule, AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();

    await request(app.getHttpServer())
      .post("/files")
      .send({ files: [] })
      .expect(404);

    const response = await request(app.getHttpServer())
      .post("/graphql")
      .send({
        operationName: "CreateTemporaryFileUploads",
        query: /* GraphQL */ `
          mutation CreateTemporaryFileUploads(
            $input: [TemporaryFileUploadInput!]!
          ) {
            createTemporaryFileUploads(input: $input) {
              __typename
              url
              resourceUrl
              fields {
                name
                value
              }
            }
          }
        `,
        variables: {
          input: [
            {
              fileSize: 512,
              mimeType: "image/png",
              name: "avatar.png",
            },
          ],
        },
      })
      .expect(200);
    const body = response.body as TemporaryFileUploadResponse;

    expect(body.errors).toBeUndefined();
    expect(body.data?.createTemporaryFileUploads).toHaveLength(1);
    expect(body.data?.createTemporaryFileUploads[0]?.__typename).toBe(
      "TemporaryFileUpload",
    );
    expect(body.data?.createTemporaryFileUploads[0]?.url).toContain(
      "localhost:9000/test-bucket",
    );
    expect(body.data?.createTemporaryFileUploads[0]?.resourceUrl).toContain(
      "http://localhost:9000/test-bucket/tmp/",
    );
    expect(body.data?.createTemporaryFileUploads[0]?.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: "key" }),
        { name: "Content-Type", value: "image/png" },
      ]),
    );
  });
});
