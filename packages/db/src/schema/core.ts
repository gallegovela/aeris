import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => instant("created_at").notNull().defaultNow();

export const hospital = pgTable(
  "hospital",
  {
    id: uuid("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: text("status").notNull().default("active"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("hospital_slug_uq").on(t.slug),
    check("hospital_status_ck", sql`${t.status} in ('active', 'archived')`),
  ],
);

export const account = pgTable(
  "account",
  {
    id: uuid("id").primaryKey(),
    email: text("email").notNull(),
    fullName: text("full_name"),
    firstName: text("first_name"),
    lastName: text("last_name"),
    emailVerifiedAt: instant("email_verified_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("account_email_uq").on(sql`lower(${t.email})`)],
);

export const platformRoleAssignment = pgTable(
  "platform_role_assignment",
  {
    accountId: uuid("account_id").notNull(),
    role: text("role").notNull(),
    grantedBy: uuid("granted_by"),
    grantedAt: instant("granted_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "platform_role_assignment_pk", columns: [t.accountId, t.role] }),
    check("platform_role_assignment_role_ck", sql`${t.role} = 'platform_admin'`),
    foreignKey({
      name: "platform_role_assignment_account_id_fk",
      columns: [t.accountId],
      foreignColumns: [account.id],
    }),
    foreignKey({
      name: "platform_role_assignment_granted_by_fk",
      columns: [t.grantedBy],
      foreignColumns: [account.id],
    }),
  ],
);

export const membership = pgTable(
  "membership",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    accountId: uuid("account_id").notNull(),
    alias: text("alias").notNull(),
    isAdmin: boolean("is_admin").notNull().default(false),
    status: text("status").notNull(),
    createdAt: createdAt(),
    /** Solo el día (Madrid) del último acceso. No sale en ninguna respuesta (RF-DSH-09). */
    lastAccessOn: date("last_access_on"),
  },
  (t) => [
    unique("membership_hospital_id_account_id_uq").on(t.hospitalId, t.accountId),
    uniqueIndex("membership_hospital_id_alias_uq").on(t.hospitalId, sql`lower(${t.alias})`),
    unique("membership_hospital_id_id_uq").on(t.hospitalId, t.id),
    unique("membership_id_hospital_id_account_id_uq").on(t.id, t.hospitalId, t.accountId),
    check("membership_status_ck", sql`${t.status} in ('active', 'suspended')`),
    check("membership_alias_ck", sql`char_length(${t.alias}) between 2 and 30`),
    index("membership_hospital_id_is_admin_status_idx").on(t.hospitalId, t.isAdmin, t.status),
    foreignKey({
      name: "membership_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "membership_account_id_fk",
      columns: [t.accountId],
      foreignColumns: [account.id],
    }),
  ],
);

export const invitation = pgTable(
  "invitation",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    email: text("email").notNull(),
    createdBy: uuid("created_by"),
    createdAt: createdAt(),
    revokedAt: instant("revoked_at"),
    isAdmin: boolean("is_admin").notNull().default(false),
    usedAt: instant("used_at"),
    /** El propuesto por quien invita. */
    alias: text("alias"),
    /** Fecha de incorporación del residente. */
    joinDate: date("join_date"),
  },
  (t) => [
    unique("invitation_hospital_id_id_uq").on(t.hospitalId, t.id),
    check("invitation_alias_ck", sql`${t.alias} is null or char_length(${t.alias}) between 2 and 30`),
    uniqueIndex("invitation_hospital_id_alias_uq")
      .on(t.hospitalId, sql`lower(${t.alias})`)
      .where(sql`${t.revokedAt} is null and ${t.usedAt} is null`),
    uniqueIndex("invitation_hospital_id_email_uq")
      .on(t.hospitalId, sql`lower(${t.email})`)
      .where(sql`${t.revokedAt} is null and ${t.usedAt} is null`),
    foreignKey({
      name: "invitation_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "invitation_created_by_fk",
      columns: [t.hospitalId, t.createdBy],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
  ],
);

export const magicLink = pgTable("magic_link", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  expiresAt: instant("expires_at").notNull(),
  usedAt: instant("used_at"),
  createdAt: createdAt(),
});

export const session = pgTable(
  "session",
  {
    idHash: text("id_hash").primaryKey(),
    accountId: uuid("account_id").notNull(),
    activeHospitalId: uuid("active_hospital_id"),
    activeMembershipId: uuid("active_membership_id"),
    createdAt: createdAt(),
    expiresAt: instant("expires_at").notNull(),
    lastSeenAt: instant("last_seen_at").notNull(),
  },
  (t) => [
    index("session_account_id_idx").on(t.accountId),
    // Con hospital y sin membresía: la consulta del rol de plataforma.
    check(
      "session_active_membership_ck",
      sql`${t.activeMembershipId} is null or ${t.activeHospitalId} is not null`,
    ),
    foreignKey({
      name: "session_account_id_fk",
      columns: [t.accountId],
      foreignColumns: [account.id],
    }),
    foreignKey({
      name: "session_active_hospital_id_fk",
      columns: [t.activeHospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "session_active_membership_fk",
      columns: [t.activeMembershipId, t.activeHospitalId, t.accountId],
      foreignColumns: [membership.id, membership.hospitalId, membership.accountId],
    }),
  ],
);

export const rateLimit = pgTable(
  "rate_limit",
  {
    key: text("key").notNull(),
    windowStart: instant("window_start").notNull(),
    count: integer("count").notNull(),
  },
  (t) => [primaryKey({ name: "rate_limit_pk", columns: [t.key, t.windowStart] })],
);

export const auditEvent = pgTable(
  "audit_event",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id"),
    actorAccountId: uuid("actor_account_id").notNull(),
    action: text("action").notNull(),
    target: text("target").notNull(),
    at: instant("at").notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "audit_event_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "audit_event_actor_account_id_fk",
      columns: [t.actorAccountId],
      foreignColumns: [account.id],
    }),
  ],
);

export const file = pgTable(
  "file",
  {
    id: uuid("id").primaryKey(),
    hospitalId: uuid("hospital_id").notNull(),
    ownerMembershipId: uuid("owner_membership_id").notNull(),
    purpose: text("purpose").notNull(),
    mime: text("mime").notNull(),
    bytes: integer("bytes").notNull(),
    storageKey: text("storage_key").notNull(),
    encrypted: boolean("encrypted").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("file_hospital_id_id_uq").on(t.hospitalId, t.id),
    unique("file_storage_key_uq").on(t.storageKey),
    check("file_purpose_ck", sql`${t.purpose} in ('question_image', 'case_image', 'achievement_proof')`),
    index("file_hospital_id_purpose_idx").on(t.hospitalId, t.purpose),
    foreignKey({
      name: "file_hospital_id_fk",
      columns: [t.hospitalId],
      foreignColumns: [hospital.id],
    }),
    foreignKey({
      name: "file_owner_membership_id_fk",
      columns: [t.hospitalId, t.ownerMembershipId],
      foreignColumns: [membership.hospitalId, membership.id],
    }),
  ],
);
