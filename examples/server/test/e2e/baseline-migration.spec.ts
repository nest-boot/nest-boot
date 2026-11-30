import { Migrator } from '@mikro-orm/migrations';
import { MikroORM } from '@mikro-orm/postgresql';
import { TsMorphMetadataProvider } from '@mikro-orm/reflection';
import { entities as authEntities, workspaceEntities } from '@nest-boot/auth';
import {
  CustomFieldDefinition,
  CustomFieldDeletion,
  CustomFieldReference,
} from '@nest-boot/custom-field';
import { Jwk } from '@nest-boot/jwt';
import { v7 as uuidv7 } from 'uuid';

import { AgentConversation } from '../../src/app/agent/entities/agent-conversation.entity.js';
import { AgentMemory } from '../../src/app/agent/entities/agent-memory.entity.js';
import { AgentMessage } from '../../src/app/agent/entities/agent-message.entity.js';
import { AgentSkill } from '../../src/app/agent-skill/entities/agent-skill.entity.js';
import { Comment } from '../../src/app/comment/entities/comment.entity.js';
import { File } from '../../src/app/file/entities/file.entity.js';
import { FileDeletion } from '../../src/app/file/entities/file-deletion.entity.js';
import { FileReference } from '../../src/app/file/entities/file-reference.entity.js';
import { Issue } from '../../src/app/issue/entities/issue.entity.js';
import { IssueSequence } from '../../src/app/issue/entities/issue-sequence.entity.js';
import { IssueLabel } from '../../src/app/issue-label/entities/issue-label.entity.js';
import { IssueLabelAssignment } from '../../src/app/issue-label/entities/issue-label-assignment.entity.js';
import { Project } from '../../src/app/project/entities/project.entity.js';
import { WorkflowState } from '../../src/app/workflow-state/entities/workflow-state.entity.js';
import { Migration00000000000000_Initial } from '../../src/database/migrations/Migration00000000000000_Initial.js';
import { Migration20261124033228_ProjectManagementSchema } from '../../src/database/migrations/Migration20261124033228_ProjectManagementSchema.js';
import { createDatabaseFixture } from '../postgres.fixture.js';

it('builds the current example schema from ordered migrations and can roll back and rebuild it', async () => {
  const fixture = await createDatabaseFixture();
  const options = {
    clientUrl: fixture.connectionString,
    entities: [
      ...authEntities,
      CustomFieldDefinition,
      CustomFieldDeletion,
      CustomFieldReference,
      Jwk,
      ...workspaceEntities,
      AgentConversation,
      AgentMemory,
      AgentMessage,
      AgentSkill,
      Comment,
      File,
      FileDeletion,
      FileReference,
      Issue,
      IssueLabelAssignment,
      IssueLabel,
      Project,
      IssueSequence,
      WorkflowState,
    ],
    metadataProvider: TsMorphMetadataProvider,
    metadataCache: { enabled: false },
    extensions: [Migrator],
    migrations: {
      path: './src/database/migrations',
      pathTs: './src/database/migrations',
      snapshotName: '.snapshot-postgres',
      snapshotOnMigrate: false,
    },
  };
  const orm = await MikroORM.init(options);
  try {
    expect((await orm.migrator.up()).map(({ name }) => name)).toEqual([
      Migration00000000000000_Initial.name,
      Migration20261124033228_ProjectManagementSchema.name,
    ]);
    const identifiers = await fixture.pool.query(`
      select table_name, column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'workspace' and column_name = 'slug'
      order by table_name
    `);
    expect(identifiers.rows).toEqual([
      {
        table_name: 'workspace',
        column_name: 'slug',
        data_type: 'text',
        is_nullable: 'NO',
      },
    ]);
    const resourceIds = await fixture.pool.query(
      `select table_name, data_type
       from information_schema.columns
       where table_schema = 'public' and column_name = 'id'
         and table_name in ('agent_skill', 'comment', 'file', 'issue', 'label', 'project', 'workflow_state')
       order by table_name`,
    );
    expect(resourceIds.rows).toEqual(
      [
        'agent_skill',
        'comment',
        'file',
        'issue',
        'label',
        'project',
        'workflow_state',
      ].map((table) => ({
        table_name: table,
        data_type: 'uuid',
      })),
    );
    const agentIds = await fixture.pool.query(`
      select table_name, column_name, data_type
      from information_schema.columns
      where table_schema = 'public'
        and (table_name, column_name) in (
          ('agent_conversation', 'id'),
          ('agent_conversation', 'resource_id'),
          ('agent_memory', 'id'),
          ('agent_message', 'conversation_id'),
          ('agent_message', 'id'),
          ('agent_message', 'workspace_id')
        )
      order by table_name, column_name
    `);
    expect(agentIds.rows).toEqual(
      [
        ['agent_conversation', 'id'],
        ['agent_conversation', 'resource_id'],
        ['agent_memory', 'id'],
        ['agent_message', 'conversation_id'],
        ['agent_message', 'id'],
        ['agent_message', 'workspace_id'],
      ].map(([table_name, column_name]) => ({
        table_name,
        column_name,
        data_type: 'uuid',
      })),
    );
    const fieldColumns = await fixture.pool.query(`
      select table_name, column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = 'public' and column_name in ('metadata', 'custom_fields') and table_name in ('agent_skill', 'comment', 'file', 'issue', 'label', 'project')
      order by table_name
    `);
    expect(fieldColumns.rows).toEqual(
      ['file', 'issue', 'project'].map((table) => ({
        column_name: 'custom_fields',
        table_name: table,
        data_type: 'jsonb',
        is_nullable: 'NO',
      })),
    );
    // Bypass all application validation to verify the database boundary itself.
    const constraint = 'workspace_slug_check';
    const insert = (value: string) =>
      fixture.pool.query(
        'insert into workspace (id, name, slug) values ($1, $2, $3) returning id',
        [uuidv7(), 'Check fixture', value],
      );
    for (const value of ['abc', 'a-2', 'z'.repeat(30)]) {
      await expect(insert(value)).resolves.toHaveProperty('rowCount', 1);
    }
    const target = await insert('check-update');
    for (const value of [
      '',
      'ab',
      'a'.repeat(31),
      '0user',
      'Alice',
      '-alice',
      'alice-',
      'alice--ops',
      'alice_ops',
      'alice/ops',
      ' alice',
      'alice ',
      'alice\n',
      'alice\r',
      'Kelvin',
      'équipe',
      'ａｌｉｃｅ',
    ]) {
      await expect(insert(value)).rejects.toMatchObject({
        code: '23514',
        constraint,
      });
      await expect(
        fixture.pool.query('update workspace set slug = $1 where id = $2', [
          value,
          target.rows[0].id,
        ]),
      ).rejects.toMatchObject({ code: '23514', constraint });
    }
    const listed = await MikroORM.init({
      ...options,
      migrations: {
        ...options.migrations,
        migrationsList: [
          Migration00000000000000_Initial,
          Migration20261124033228_ProjectManagementSchema,
        ],
      },
    });
    try {
      expect(await listed.migrator.getPending()).toEqual([]);
      expect(await listed.migrator.up()).toEqual([]);
    } finally {
      await listed.close();
    }
    const columns = await fixture.pool.query(
      "select column_name, data_type, is_nullable from information_schema.columns where table_schema = 'public' and table_name = 'api_key' and column_name in ('enabled', 'revoked_at') order by column_name",
    );
    expect(columns.rows).toEqual([
      {
        column_name: 'revoked_at',
        data_type: 'timestamp with time zone',
        is_nullable: 'YES',
      },
    ]);
    expect(await orm.migrator.getPending()).toEqual([]);
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe('');
    expect(await orm.migrator.checkSchema()).toBe(false);

    const { rows } = await fixture.pool.query<{ tablename: string }>(
      "select tablename from pg_tables where schemaname = 'public' order by tablename",
    );
    expect(rows.map(({ tablename }) => tablename)).toEqual([
      'account',
      'agent_conversation',
      'agent_memory',
      'agent_message',
      'agent_skill',
      'api_key',
      'comment',
      'custom_field_definition',
      'custom_field_deletion',
      'custom_field_reference',
      'file',
      'file_deletion',
      'file_reference',
      'issue',
      'issue_label',
      'issue_sequence',
      'jwk',
      'label',
      'mikro_orm_migrations',
      'project',
      'session',
      'system_account',
      'user',
      'verification',
      'workflow_state',
      'workspace',
      'workspace_invitation',
      'workspace_member',
    ]);

    await orm.migrator.down({ to: 0 });
    expect(await orm.migrator.getExecuted()).toEqual([]);
    expect(
      (
        await fixture.pool.query(
          "select to_regclass('public.project') as project",
        )
      ).rows,
    ).toEqual([{ project: null }]);
    expect(
      (
        await fixture.pool.query<{ extname: string }>(
          "select extname from pg_extension where extname in ('uuid-ossp', 'pgcrypto') order by extname",
        )
      ).rows.map(({ extname }) => extname),
    ).toEqual(['pgcrypto', 'uuid-ossp']);

    expect(await orm.migrator.up()).toHaveLength(2);
    expect(await orm.schema.getUpdateSchemaSQL({ wrap: false })).toBe('');
    expect(await orm.migrator.checkSchema()).toBe(false);
  } finally {
    await orm.close();
    await fixture.close();
  }
}, 60_000);
