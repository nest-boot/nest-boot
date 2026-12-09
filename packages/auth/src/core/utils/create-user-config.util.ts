import type { Mailer } from "@nest-boot/mailer";
import type { BetterAuthOptions } from "better-auth";

import {
  DEFAULT_LANGUAGE,
  DEFAULT_TIMEZONE,
  languageSchema,
  timezoneSchema,
} from "../../common/schemas/regional-preferences.schema.js";
import type { AuthModuleUserOptions } from "../interfaces/auth-module-user-options.interface.js";

type UserConfig = NonNullable<BetterAuthOptions["user"]>;

type DeleteUser = (
  userId: string,
  beforeDelete?: () => Promise<void>,
) => Promise<void>;

/**
 * Registers regional preferences and mailer-backed defaults in Better Auth.
 * @param mailer - Mailer used to deliver authentication emails.
 * @param options - Configuration for this operation.
 * @param deleteUser - Callback that removes the user and related records.
 * @returns Better Auth user options with email-change and deletion hooks.
 */
export function createUserConfig(
  mailer: Mailer,
  options?: AuthModuleUserOptions,
  deleteUser?: DeleteUser,
): UserConfig {
  const config: UserConfig = {
    additionalFields: {
      timezone: {
        type: "string",
        required: false,
        defaultValue: DEFAULT_TIMEZONE,
        validator: { input: timezoneSchema },
      },
      language: {
        type: "string",
        required: false,
        defaultValue: DEFAULT_LANGUAGE,
        validator: { input: languageSchema },
      },
    },
  };
  if (options?.changeEmail !== undefined) {
    config.changeEmail = options.changeEmail;
  }
  if (options?.deleteUser !== undefined) {
    const beforeDelete = options.deleteUser.beforeDelete;
    config.deleteUser = {
      ...options.deleteUser,
      ...(deleteUser
        ? {
            beforeDelete: async (user, request) => {
              await deleteUser(
                user.id,
                beforeDelete
                  ? async () => {
                      await beforeDelete(user, request);
                    }
                  : undefined,
              );
            },
          }
        : {}),
    };
  }

  if (!config.changeEmail?.enabled) {
    return config;
  }
  if (config.changeEmail.sendChangeEmailConfirmation) {
    return config;
  }

  return {
    ...config,
    changeEmail: {
      ...config.changeEmail,
      sendChangeEmailConfirmation: async ({ newEmail, url, user }) => {
        await mailer.sendMail({
          to: user.email,
          subject: "Confirm your email change",
          text: [
            `Confirm changing your email address to ${newEmail}:`,
            url,
          ].join("\n\n"),
        });
      },
    },
  };
}
