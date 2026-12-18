import { ConfigService } from "@nest-boot/config";
import { Injectable, Module } from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import type JSONTransport from "nodemailer/lib/json-transport/index.js";
import Mailer from "nodemailer/lib/mailer/index.js";
import SMTPConnection from "nodemailer/lib/smtp-connection/index.js";

import { createConfigStub } from "../../config/test/fixtures/create-config-stub.mjs";
import { MailerModule } from "./mailer.module.js";

@Injectable()
class MailerConsumer {
  constructor(readonly mailer: Mailer) {}
}

@Module({
  imports: [MailerModule],
  providers: [MailerConsumer],
})
class FeatureModule {}

describe("MailerModule", () => {
  const modules: TestingModule[] = [];

  afterEach(async () => {
    await Promise.all(modules.splice(0).map((module) => module.close()));
    vi.unstubAllEnvs();
  });

  it("exports Mailer to feature modules and applies Nodemailer URL/sender defaults", async () => {
    vi.stubEnv(
      "SMTP_URL",
      "smtps://mailer-user:mailer-password@smtp.example.com",
    );
    vi.stubEnv("SMTP_FROM", "Example <no-reply@example.com>");

    const module = await compile(MailerModule, FeatureModule);
    const mailer = module.get(Mailer);
    const connection = new SMTPConnection(mailer.options);

    expect(module.get(MailerConsumer).mailer).toBe(mailer);
    expect(mailer.options).toMatchObject({
      auth: {
        pass: "mailer-password",
        user: "mailer-user",
      },
      host: "smtp.example.com",
    });
    expect(connection.port).toBe(465);
    expect(mailer._defaults.from).toBe("Example <no-reply@example.com>");
  });

  it.each([
    [{}, { jsonTransport: true }],
    [{ SMTP_HOST: "mailpit" }, { host: "mailpit" }],
    [{ SMTP_URL: "smtp://mailpit:1025" }, { host: "mailpit", port: 1025 }],
  ] as const)(
    "uses JSON in testing only without SMTP settings (%j)",
    async (smtp, expected) => {
      const module = await Test.createTestingModule({
        imports: [MailerModule.forRoot()],
      })
        .overrideProvider(ConfigService)
        .useValue(createConfigStub({ NODE_ENV: "testing", ...smtp }))
        .compile();
      modules.push(module);
      expect(module.get(Mailer).options).toMatchObject(expected);
    },
  );

  it.each(["sync", "async"] as const)(
    "registers explicit options via %s registration",
    async (mode) => {
      vi.stubEnv("SMTP_HOST", "ignored.example.com");
      const options = {
        host: `${mode}.example.com`,
        port: 2525,
        secure: false,
      };
      const useFactory = vi.fn(() => options);

      const module = await compile(
        mode === "sync"
          ? MailerModule.forRoot(options)
          : MailerModule.forRootAsync({ useFactory }),
      );

      if (mode === "async") {
        expect(useFactory).toHaveBeenCalledOnce();
      }
      expect(module.get(Mailer).options).toMatchObject(options);
    },
  );

  it("sends mail with environment defaults and per-message overrides", async () => {
    vi.stubEnv("SMTP_FROM", "Example <no-reply@example.com>");
    const module = await compile(MailerModule.forRoot({ jsonTransport: true }));
    const mailer = module.get<Mailer<JSONTransport.SentMessageInfo>>(Mailer);

    const result = await mailer.sendMail({
      to: "recipient@example.com",
      subject: "Welcome",
      text: "Hello from Nest Boot",
    });

    expect(JSON.parse(result.message)).toMatchObject({
      from: { address: "no-reply@example.com", name: "Example" },
      to: [{ address: "recipient@example.com", name: "" }],
      subject: "Welcome",
      text: "Hello from Nest Boot",
    });

    const override = await mailer.sendMail({
      from: "override@example.com",
      to: "recipient@example.com",
      text: "Custom sender",
    });
    expect(JSON.parse(override.message).from.address).toBe(
      "override@example.com",
    );
  });

  it("rejects invalid SMTP environment values", async () => {
    vi.stubEnv("SMTP_PORT", "invalid");

    await expect(compile(MailerModule)).rejects.toThrow(
      "SMTP_PORT must be an integer between 1 and 65535",
    );
  });

  it("reads SMTP configuration through ConfigService instead of process.env directly", async () => {
    vi.stubEnv("SMTP_HOST", "ambient.example.com");
    vi.stubEnv("SMTP_PORT", "invalid");

    const module = await Test.createTestingModule({
      imports: [MailerModule],
    })
      .overrideProvider(ConfigService)
      .useValue(
        createConfigStub({
          SMTP_HOST: "config.example.com",
          SMTP_PORT: "2525",
          SMTP_FROM: "Config <config@example.com>",
        }),
      )
      .compile();
    modules.push(module);
    const mailer = module.get(Mailer);

    expect(mailer.options).toMatchObject({
      host: "config.example.com",
      port: 2525,
    });
    expect(mailer._defaults.from).toBe("Config <config@example.com>");
  });
  /**
   * Returns compiled Nest testing module.
   * @param mailerModule - Mailer module registration to test.
   * @param featureModule - Optional consumer feature module.
   * @returns Compiled Nest testing module.
   */
  async function compile(
    mailerModule: typeof MailerModule | ReturnType<typeof MailerModule.forRoot>,
    featureModule?: typeof FeatureModule,
  ): Promise<TestingModule> {
    const module = await Test.createTestingModule({
      imports: [mailerModule, ...(featureModule ? [featureModule] : [])],
    }).compile();
    modules.push(module);
    return module;
  }
});
