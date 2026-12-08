import { Public } from "@nest-boot/common";
import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";

import { getAuthAbility } from "../../common/utils/get-auth-ability.util.js";
import { serializeAbilityRules } from "../../common/utils/serialize-ability-rules.util.js";
import { AuthUser } from "../decorators/auth-user.decorator.js";
import { AuthAbilityRuleType } from "../dtos/auth-ability-rule-type.object.js";
import { AuthChangeEmailInput } from "../dtos/auth-change-email.input.js";
import { AuthChangePasswordInput } from "../dtos/auth-change-password.input.js";
import { AuthChangePasswordResultType } from "../dtos/auth-change-password-result-type.object.js";
import { AuthDeleteUserInput } from "../dtos/auth-delete-user.input.js";
import { AuthDeleteUserResultType } from "../dtos/auth-delete-user-result-type.object.js";
import { AuthLinkSocialAccountInput } from "../dtos/auth-link-social-account.input.js";
import { AuthLinkSocialAccountResultType } from "../dtos/auth-link-social-account-result-type.object.js";
import { AuthRequestPasswordResetInput } from "../dtos/auth-request-password-reset.input.js";
import { AuthRequestPasswordResetResultType } from "../dtos/auth-request-password-reset-result-type.object.js";
import { AuthResetPasswordInput } from "../dtos/auth-reset-password.input.js";
import { AuthSendVerificationEmailInput } from "../dtos/auth-send-verification-email.input.js";
import { AuthSignInInput } from "../dtos/auth-sign-in.input.js";
import { AuthSignInResultType } from "../dtos/auth-sign-in-result-type.object.js";
import { AuthSignInSocialInput } from "../dtos/auth-sign-in-social.input.js";
import { AuthSignInSocialResultType } from "../dtos/auth-sign-in-social-result-type.object.js";
import { AuthSignUpInput } from "../dtos/auth-sign-up.input.js";
import { AuthSocialProviderType } from "../dtos/auth-social-provider-type.object.js";
import { AuthUpdateUserInput } from "../dtos/auth-update-user.input.js";
import { PasswordPolicy } from "../dtos/password-policy.object.js";
import { SignUpPayload } from "../dtos/sign-up-payload.object.js";
import { User } from "../entities/user.entity.js";
import { AuthService } from "../services/auth.service.js";
import { toAbilityRuleTypes } from "../utils/to-ability-rule-types.util.js";

/** GraphQL transport for application authentication operations. */
@Resolver(() => User)
export class AuthResolver {
  /**
   * Creates the authentication resolver.
   * @param authService - Application authentication service.
   */
  constructor(private readonly authService: AuthService) {}

  /**
   * Returns password limits without requiring a session.
   * @returns Configured password length limits.
   */
  @Public()
  @Query(() => PasswordPolicy, {
    description:
      "Returns the configured minimum and maximum password length policy without requiring authentication.",
  })
  passwordPolicy(): PasswordPolicy {
    return this.authService.getPasswordPolicy();
  }

  /**
   * Returns the currently authenticated user.
   * @param user - Authenticated user, or null for anonymous and system credentials.
   * @returns Authenticated user from the current request.
   */
  @Public()
  @Query(() => User, {
    nullable: true,
    description:
      "Returns the user authenticated on the current request, or null for anonymous and non-user credentials.",
  })
  currentUser(@AuthUser() user: User | null): User | null {
    return user;
  }

  /**
   * Returns the social and generic OAuth providers enabled by the server.
   * @returns Available social authentication providers.
   */
  @Public()
  @Query(() => [AuthSocialProviderType], {
    description:
      "Lists external social and OpenID Connect identity providers enabled on this server.",
  })
  async socialProviders(): Promise<AuthSocialProviderType[]> {
    return await this.authService.listSocialProviders();
  }

  /**
   * Returns the unified effective CASL rules for the current request identity.
   * @returns Serializable authorization rules for the current request.
   */
  @Query(() => [AuthAbilityRuleType], {
    description:
      "Returns the effective CASL authorization rules evaluated for the current caller and active workspace context.",
  })
  currentAbilityRules(): AuthAbilityRuleType[] {
    return toAbilityRuleTypes(serializeAbilityRules(getAuthAbility()));
  }

  /**
   * Registers a user with an email address and password.
   * @param input - Requested field values for the operation.
   * @returns Created user identifier and optional session token.
   */
  @Public()
  @Mutation(() => SignUpPayload, {
    description:
      "Registers a new user account with an email address and password.",
  })
  async signUp(
    @Args("input", {
      description: "Profile details and password for the new user account.",
    })
    input: AuthSignUpInput,
  ): Promise<SignUpPayload> {
    return await this.authService.signUpPayload({ ...input });
  }

  /**
   * Signs in with an email address and password.
   * @param input - Requested field values for the operation.
   * @returns Sign-in response with the authenticated user.
   */
  @Public()
  @Mutation(() => AuthSignInResultType, {
    description:
      "Authenticates a user with an email address and password and establishes a session.",
  })
  async signIn(
    @Args("input", {
      description: "Email/password credentials and session options.",
    })
    input: AuthSignInInput,
  ): Promise<AuthSignInResultType> {
    return await this.authService.signInEntity(input);
  }

  /**
   * Starts a social or generic OAuth sign-in flow.
   * @param input - Requested field values for the operation.
   * @returns Social sign-in result and any redirect information.
   */
  @Public()
  @Mutation(() => AuthSignInSocialResultType, {
    description:
      "Initiates a social or OpenID Connect authentication flow and returns the provider authorization URL.",
  })
  async signInSocial(
    @Args("input", {
      description: "Identity provider identifier and OAuth redirect options.",
    })
    input: AuthSignInSocialInput,
  ): Promise<AuthSignInSocialResultType> {
    return await this.authService.signInSocialEntity({
      ...input,
      disableRedirect: true,
    });
  }

  /**
   * Signs out and forwards the session-cookie removal header.
   * @returns Whether the current session was signed out successfully.
   */
  @Public()
  @Mutation(() => Boolean, {
    description:
      "Terminates the current session and clears the authentication session cookie.",
  })
  async signOut(): Promise<boolean> {
    return await this.authService.signOut();
  }

  /**
   * Sends an email-verification message.
   * @param input - Requested field values for the operation.
   * @returns Whether the verification email request succeeded.
   */
  @Public()
  @Mutation(() => Boolean, {
    description:
      "Sends an email-address verification link to the specified user email.",
  })
  async sendVerificationEmail(
    @Args("input", {
      description: "Email address to verify and optional redirect URL.",
    })
    input: AuthSendVerificationEmailInput,
  ): Promise<boolean> {
    return await this.authService.sendVerificationEmail(input);
  }

  /**
   * Requests an enumeration-safe password-reset message.
   * @param input - Requested field values for the operation.
   * @returns Password reset request status and message.
   */
  @Public()
  @Mutation(() => AuthRequestPasswordResetResultType, {
    description:
      "Sends a password-reset link if the email belongs to an existing account, returning an enumeration-safe response.",
  })
  async requestPasswordReset(
    @Args("input", {
      description:
        "Account email address and optional password-reset redirect URL.",
    })
    input: AuthRequestPasswordResetInput,
  ): Promise<AuthRequestPasswordResetResultType> {
    return await this.authService.requestPasswordReset(input);
  }

  /**
   * Resets a password with a password-reset token.
   * @param input - Requested field values for the operation.
   * @returns Whether the password was reset successfully.
   */
  @Public()
  @Mutation(() => Boolean, {
    description:
      "Resets an account password using a valid one-time password-reset token.",
  })
  async resetPassword(
    @Args("input", {
      description: "Password-reset token and replacement password.",
    })
    input: AuthResetPasswordInput,
  ): Promise<boolean> {
    return await this.authService.resetPassword(input);
  }

  /**
   * Updates the authenticated user's profile.
   * @param input - Requested field values for the operation.
   * @returns Whether the profile update succeeded.
   */
  @Mutation(() => Boolean, {
    description:
      "Updates the display name or avatar image of the current authenticated user.",
  })
  async updateCurrentUser(
    @Args("input", {
      description: "Partial profile changes for the current user.",
    })
    input: AuthUpdateUserInput,
  ): Promise<boolean> {
    return await this.authService.updateCurrentUser({ ...input });
  }

  /**
   * Starts or completes an authenticated email change.
   * @param input - Requested field values for the operation.
   * @returns Whether the email change request succeeded.
   */
  @Mutation(() => Boolean, {
    description:
      "Initiates or applies a primary email address change for the current authenticated user.",
  })
  async changeCurrentUserEmail(
    @Args("input", {
      description: "Replacement email address and optional callback URL.",
    })
    input: AuthChangeEmailInput,
  ): Promise<boolean> {
    return await this.authService.changeCurrentUserEmail(input);
  }

  /**
   * Changes the authenticated user's password.
   * @param input - Requested field values for the operation.
   * @returns Replacement session token, when the password change issues one.
   */
  @Mutation(() => AuthChangePasswordResultType, {
    description:
      "Changes the current authenticated user's password after verifying their existing password.",
  })
  async changeCurrentUserPassword(
    @Args("input", {
      description:
        "Current password, replacement password, and session revocation option.",
    })
    input: AuthChangePasswordInput,
  ): Promise<AuthChangePasswordResultType> {
    return await this.authService.changeCurrentUserPassword(input);
  }

  /**
   * Adds a credential password to the authenticated account.
   * @param newPassword - New plaintext password to validate and store.
   * @returns Whether the credential password was set successfully.
   */
  @Mutation(() => Boolean, {
    description:
      "Sets an initial credential password on a social-only authenticated user account.",
  })
  async setCurrentUserPassword(
    @Args("newPassword", {
      description:
        "New plaintext password meeting the active `passwordPolicy` limits.",
    })
    newPassword: string,
  ): Promise<boolean> {
    return await this.authService.setCurrentUserPassword(newPassword);
  }

  /**
   * Requests deletion of the authenticated user.
   * @param input - Requested field values for the operation.
   * @returns Account deletion status and any redirect information.
   */
  @Mutation(() => AuthDeleteUserResultType, {
    description:
      "Requests or confirms permanent deletion of the current authenticated user account.",
  })
  async deleteCurrentUser(
    @Args("input", {
      nullable: true,
      defaultValue: {},
      description:
        "Optional password, verification token, or callback URL confirming account deletion.",
    })
    input?: AuthDeleteUserInput,
  ): Promise<AuthDeleteUserResultType> {
    return await this.authService.deleteCurrentUser(input ?? {});
  }

  /**
   * Starts a social or OpenID Connect account-linking flow.
   * @param input - Requested field values for the operation.
   * @returns Account linking response and any provider redirect URL.
   */
  @Mutation(() => AuthLinkSocialAccountResultType, {
    description:
      "Initiates an OAuth flow to link an external social or OpenID Connect account to the current user.",
  })
  async linkCurrentUserAccount(
    @Args("input", {
      description:
        "Provider identifier, callback URLs, and optional scopes for account linking.",
    })
    input: AuthLinkSocialAccountInput,
  ): Promise<AuthLinkSocialAccountResultType> {
    return await this.authService.linkCurrentUserAccount({
      ...input,
      disableRedirect: true,
    });
  }

  /**
   * Unlinks an authentication account from the current user.
   * @param id - Identifier of the record to access.
   * @returns Whether the provider account was unlinked successfully.
   */
  @Mutation(() => Boolean, {
    description:
      "Unlinks a connected authentication provider account from the current user.",
  })
  async unlinkCurrentUserAccount(
    @Args("id", {
      type: () => ID,
      description:
        "Provider `accountId` or record identifier of the linked account to remove.",
    })
    id: string,
  ): Promise<boolean> {
    return await this.authService.unlinkCurrentUserAccount({
      accountId: id,
    });
  }
}
