import { Migration } from '@mikro-orm/migrations';

// Preserve ownership before switching history readers to flat string headers.
export class Migration20261230121825 extends Migration {
  override name = 'Migration20261230121825';

  override up(): void {
    this.addSql(`update "job"
      set headers = (headers - 'auth') || jsonb_strip_nulls(jsonb_build_object(
        'auth-user-id', headers->'auth'->'userId',
        'auth-workspace-id', headers->'auth'->'workspaceId',
        'auth-workspace-member-id', headers->'auth'->'workspaceMemberId',
        'auth-api-key-id', headers->'auth'->'apiKeyId',
        'auth-oauth-access-token-id', headers->'auth'->'oauthAccessTokenId'
      ))
      where jsonb_typeof(headers->'auth') = 'object'`);
  }

  override down(): void {
    this.addSql(`update "job"
      set headers = (headers - array[
        'auth-user-id', 'auth-workspace-id', 'auth-workspace-member-id',
        'auth-api-key-id', 'auth-oauth-access-token-id'
      ]) || jsonb_build_object('auth', jsonb_strip_nulls(jsonb_build_object(
        'userId', headers->'auth-user-id',
        'workspaceId', headers->'auth-workspace-id',
        'workspaceMemberId', headers->'auth-workspace-member-id',
        'apiKeyId', headers->'auth-api-key-id',
        'oauthAccessTokenId', headers->'auth-oauth-access-token-id'
      )))
      where headers->>'auth-user-id' is not null or headers->>'auth-workspace-id' is not null`);
  }
}
