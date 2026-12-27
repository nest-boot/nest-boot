import { Migration } from '@mikro-orm/migrations';

export class Migration20261226132556 extends Migration {
  override name = 'Migration20261226132556';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "issue_suggestion" add "auto_applied" boolean not null default false, add "reviewed_by_id" uuid null;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_reviewed_by_id_foreign" foreign key ("reviewed_by_id") references "workspace_member" ("id") on delete set null;`,
    );

    this.addSql(
      `alter table "workspace_settings" add "triage_intelligence_assignee_mode" text not null default 'SUGGEST', add "triage_intelligence_project_mode" text not null default 'SUGGEST', add "triage_intelligence_label_mode" text not null default 'SUGGEST', add "triage_intelligence_related_issue_mode" text not null default 'SUGGEST', add "triage_intelligence_similar_issue_mode" text not null default 'SUGGEST';`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_assignee_mode_check" check ("triage_intelligence_assignee_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_project_mode_check" check ("triage_intelligence_project_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_label_mode_check" check ("triage_intelligence_label_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_related_issue_mode_check" check ("triage_intelligence_related_issue_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_similar_issue_mode_check" check ("triage_intelligence_similar_issue_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_reviewed_by_id_foreign";`,
    );

    this.addSql(
      `alter table "issue_suggestion" drop column "auto_applied", drop column "reviewed_by_id";`,
    );

    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_triage_intelligence_assignee_mode_check";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_triage_intelligence_project_mode_check";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_triage_intelligence_label_mode_check";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_triage_intelligence_related_issue_mode_check";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_triage_intelligence_similar_issue_mode_check";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop column "triage_intelligence_assignee_mode", drop column "triage_intelligence_project_mode", drop column "triage_intelligence_label_mode", drop column "triage_intelligence_related_issue_mode", drop column "triage_intelligence_similar_issue_mode";`,
    );
  }
}
