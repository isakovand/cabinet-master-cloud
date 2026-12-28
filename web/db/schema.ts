import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const accounts = sqliteTable('accounts', {
  id: text('id').primaryKey(),
  login: text('login').notNull(),
  email: text('email').notNull().default(''),
  companyName: text('company_name').notNull().default(''),
  passwordPhc: text('password_phc'),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: text('locked_until'),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  disabledAt: text('disabled_at'),
  mustChangePassword: integer('must_change_password').notNull().default(0),
  defaultDrawerSlideSystem: text('default_drawer_slide_system').notNull().default('grass')
}, (table) => [
  uniqueIndex('idx_accounts_login').on(table.login)
]);

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  accountId: text('account_id').notNull().references(() => accounts.id),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  revokedAt: text('revoked_at')
}, (table) => [
  index('idx_sessions_account').on(table.accountId)
]);

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull().references(() => accounts.id),
  name: text('name').notNull(),
  documentJson: text('document_json').notNull(),
  schemaVersion: integer('schema_version').notNull(),
  revision: integer('revision').notNull().default(1),
  moduleCount: integer('module_count').notNull().default(0),
  source: text('source').notNull().default('new'),
  importHash: text('import_hash'),
  conflictOfProjectId: text('conflict_of_project_id'),
  conflictAttemptId: text('conflict_attempt_id'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  deletedAt: text('deleted_at')
}, (table) => [
  index('idx_projects_account_updated').on(table.accountId, table.updatedAt),
  index('idx_projects_account_name').on(table.accountId, table.name),
  uniqueIndex('idx_projects_account_import_hash').on(table.accountId, table.importHash),
  uniqueIndex('idx_projects_account_conflict_attempt').on(table.accountId, table.conflictAttemptId)
]);

export const adminSessions = sqliteTable('admin_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  createdAt: text('created_at').notNull(),
  lastSeenAt: text('last_seen_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  revokedAt: text('revoked_at')
});

export const drawerSlideTypes = sqliteTable('drawer_slide_types', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull().references(() => accounts.id),
  name: text('name').notNull(),
  baseSystem: text('base_system').notNull(),
  mountingJson: text('mounting_json'),
  replacedBy: text('replaced_by'),
  firstGuideOffsetMm: real('first_guide_offset_mm').notNull(),
  bottomWidthReductionMm: real('bottom_width_reduction_mm').notNull(),
  bottomDepthReductionMm: real('bottom_depth_reduction_mm').notNull(),
  rearWidthReductionMm: real('rear_width_reduction_mm').notNull(),
  lowRearHeightMm: real('low_rear_height_mm').notNull(),
  mediumRearHeightMm: real('medium_rear_height_mm').notNull(),
  highRearHeightMm: real('high_rear_height_mm').notNull(),
  createdAt: text('created_at').notNull()
}, (table) => [
  uniqueIndex('idx_drawer_slide_types_account_name').on(table.accountId, table.name)
]);

export const cutShares = sqliteTable('cut_shares', {
  id: text('id').primaryKey(),
  projectId: text('project_id').notNull().references(() => projects.id),
  accountId: text('account_id').notNull().references(() => accounts.id),
  tokenHash: text('token_hash').notNull(),
  snapshotJson: text('snapshot_json').notNull(),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at'),
  revokedAt: text('revoked_at'),
  lastOpenedAt: text('last_opened_at')
}, (table) => [
  uniqueIndex('idx_cut_shares_token_hash').on(table.tokenHash),
  index('idx_cut_shares_project_created').on(table.accountId, table.projectId, table.createdAt)
]);

export const adminLockout = sqliteTable('admin_lockout', {
  id: integer('id').primaryKey(),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: text('locked_until')
});

export const facadeTemplates = sqliteTable('facade_templates', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull().references(() => accounts.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  nameKey: text('name_key').notNull(),
  schemeJson: text('scheme_json').notNull(),
  createdAt: text('created_at').notNull()
}, (table) => [
  uniqueIndex('idx_facade_templates_account_name').on(table.accountId, table.nameKey)
]);
