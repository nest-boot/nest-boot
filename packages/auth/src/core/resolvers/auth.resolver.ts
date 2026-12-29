import { Public } from "@nest-boot/common";
import { Args, ID, Mutation, Query, Resolver } from "@nest-boot/graphql";

import { getAuthAbility } from "../../common/utils/get-auth-ability.util.js";
import { serializeAbilityRules } from "../../common/utils/serialize-ability-rules.util.js";
import { AuthUser } from "../decorators/auth-user.decorator.js";
import { AuthAbilityRuleType } from "../dtos/auth-ability-rule-type.object.js";
import { AuthPasswordResetInput } from "../dtos/auth-password-reset.input.js";
import { AuthPasswordResetRequestInput } from "../dtos/auth-password-reset-request.input.js";
import { AuthPasswordResetRequestResultType } from "../dtos/auth-password-reset-request-result-type.object.js";
import { AuthSignInInput } from "../dtos/auth-sign-in.input.js";
import { AuthSignInResultType } from "../dtos/auth-sign-in-result-type.object.js";
import { AuthSignUpInput } from "../dtos/auth-sign-up.input.js";
import { AuthSignUpPayload } from "../dtos/auth-sign-up-payload.object.js";
import { AuthSocialProviderType } from "../dtos/auth-social-provider-type.object.js";
import { AuthSocialSignInInput } from "../dtos/auth-social-sign-in.input.js";
import { AuthSocialSignInResultType } from "../dtos/auth-social-sign-in-result-type.object.js";
import { AuthVerificationEmailSendInput } from "../dtos/auth-verification-email-send.input.js";
import { CurrentUserAccountLinkInput } from "../dtos/current-user-account-link.input.js";
import { CurrentUserAccountLinkResultType } from "../dtos/current-user-account-link-result-type.object.js";
import { CurrentUserDeleteInput } from "../dtos/current-user-delete.input.js";
import { CurrentUserDeleteResultType } from "../dtos/current-user-delete-result-type.object.js";
import { CurrentUserEmailChangeInput } from "../dtos/current-user-email-change.input.js";
import { CurrentUserPasswordChangeInput } from "../dtos/current-user-password-change.input.js";
import { CurrentUserPasswordChangeResultType } from "../dtos/current-user-password-change-result-type.object.js";
import { CurrentUserUpdateInput } from "../dtos/current-user-update.input.js";
import { PasswordPolicy } from "../dtos/password-policy.object.js";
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
   * Returns the email login setting for anonymous clients.
   * @returns Whether email and password authentication is enabled.
   */
  @Public()
  @Query(() => Boolean, {
    description: "Whether this server accepts email and password sign-in.",
  })
  async authEmailPasswordEnabled(): Promise<boolean> {
    return await this.authService.isEmailPasswordEnabled();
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
  @Mutation(() => AuthSignUpPayload, {
    description:
      "Registers a new user account with an email address and password.",
  })
  async authSignUp(
    @Args("input", {
      description: "Profile details and password for the new user account.",
    })
    input: AuthSignUpInput,
  ): Promise<AuthSignUpPayload> {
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
  async authSignIn(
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
  @Mutation(() => AuthSocialSignInResultType, {
    description:
      "Initiates a social or OpenID Connect authentication flow and returns the provider authorization URL.",
  })
  async authSocialSignIn(
    @Args("input", {
      description: "Identity provider identifier and OAuth redirect options.",
    })
    input: AuthSocialSignInInput,
  ): Promise<AuthSocialSignInResultType> {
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
  async authSignOut(): Promise<boolean> {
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
  async authVerificationEmailSend(
    @Args("input", {
      description: "Email address to verify and optional redirect URL.",
    })
    input: AuthVerificationEmailSendInput,
  ): Promise<boolean> {
    return await this.authService.sendVerificationEmail(input);
  }

  /**
   * Requests an enumeration-safe password-reset message.
   * @param input - Requested field values for the operation.
   * @returns Password reset request status and message.
   */
  @Public()
  @Mutation(() => AuthPasswordResetRequestResultType, {
    description:
      "Sends a password-reset link if the email belongs to an existing account, returning an enumeration-safe response.",
  })
  async authPasswordResetRequest(
    @Args("input", {
      description:
        "Account email address and optional password-reset redirect URL.",
    })
    input: AuthPasswordResetRequestInput,
  ): Promise<AuthPasswordResetRequestResultType> {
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
  async authPasswordReset(
    @Args("input", {
      description: "Password-reset token and replacement password.",
    })
    input: AuthPasswordResetInput,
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
      "Updates the current user’s display name, avatar, language or time zone.",
  })
  async currentUserUpdate(
    @Args("input", {
      description: "Partial profile changes for the current user.",
    })
    input: CurrentUserUpdateInput,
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
  async currentUserEmailChange(
    @Args("input", {
      description: "Replacement email address and optional callback URL.",
    })
    input: CurrentUserEmailChangeInput,
  ): Promise<boolean> {
    return await this.authService.changeCurrentUserEmail(input);
  }

  /**
   * Changes the authenticated user's password.
   * @param input - Requested field values for the operation.
   * @returns Replacement session token, when the password change issues one.
   */
  @Mutation(() => CurrentUserPasswordChangeResultType, {
    description:
      "Changes the current authenticated user's password after verifying their existing password.",
  })
  async currentUserPasswordChange(
    @Args("input", {
      description:
        "Current password, replacement password, and session revocation option.",
    })
    input: CurrentUserPasswordChangeInput,
  ): Promise<CurrentUserPasswordChangeResultType> {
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
  async currentUserPasswordSet(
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
  @Mutation(() => CurrentUserDeleteResultType, {
    description:
      "Requests or confirms permanent deletion of the current authenticated user account.",
  })
  async currentUserDelete(
    @Args("input", {
      nullable: true,
      defaultValue: {},
      description:
        "Optional password, verification token, or callback URL confirming account deletion.",
    })
    input?: CurrentUserDeleteInput,
  ): Promise<CurrentUserDeleteResultType> {
    return await this.authService.deleteCurrentUser(input ?? {});
  }

  /**
   * Starts a social or OpenID Connect account-linking flow.
   * @param input - Requested field values for the operation.
   * @returns Account linking response and any provider redirect URL.
   */
  @Mutation(() => CurrentUserAccountLinkResultType, {
    description:
      "Initiates an OAuth flow to link an external social or OpenID Connect account to the current user.",
  })
  async currentUserAccountLink(
    @Args("input", {
      description:
        "Provider identifier, callback URLs, and optional scopes for account linking.",
    })
    input: CurrentUserAccountLinkInput,
  ): Promise<CurrentUserAccountLinkResultType> {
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
  async currentUserAccountUnlink(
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
