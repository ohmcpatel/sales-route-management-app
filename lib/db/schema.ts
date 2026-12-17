import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export type Contact = {
  name: string
  intro: boolean
  pres: boolean
  scan: boolean
  dl: boolean
  dd: boolean
  cbfb: boolean
  payroll: string
  note: string
}

export const employees = pgTable('employees', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  badgeId: text('badge_id'),
  role: text('role').notNull().default('rep'),
  passwordHash: text('password_hash'),
  dailyGoal: integer('daily_goal').notNull().default(5),
  active: boolean('active').notNull().default(true),
  pinHash: text('pin_hash'),
  pinFailures: integer('pin_failures').notNull().default(0),
  pinLockedUntil: timestamp('pin_locked_until', { withTimezone: true }),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const appSettings = pgTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const territories = pgTable('territories', {
  id: uuid('id').primaryKey().defaultRandom(),
  employeeId: uuid('employee_id').notNull(),
  zip: text('zip').notNull(),
  status: text('status').notNull().default('qualifying'),
  boundary: jsonb('boundary'),
  centerLat: doublePrecision('center_lat'),
  centerLng: doublePrecision('center_lng'),
  source: text('source'),
  profileSnapshot: text('profile_snapshot'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
})

export const stops = pgTable('stops', {
  id: uuid('id').primaryKey().defaultRandom(),
  territoryId: uuid('territory_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  osmId: text('osm_id'),
  name: text('name').notNull(),
  category: text('category'),
  address: text('address'),
  phone: text('phone'),
  website: text('website'),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  routeOrder: integer('route_order').notNull().default(0),
  aiStatus: text('ai_status').notNull().default('pending'),
  aiScore: integer('ai_score'),
  aiReason: text('ai_reason'),
  status: text('status').notNull().default('unscored'),
  visitDate: text('visit_date'),
  visitedAt: timestamp('visited_at', { withTimezone: true }),
  empCount: text('emp_count'),
  managerOwner: text('manager_owner'),
  notes: text('notes'),
  contacts: jsonb('contacts').$type<Contact[]>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

const ts = (name: string) => timestamp(name, { withTimezone: true })

export const businesses = pgTable('businesses', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  address: text('address'),
  city: text('city'),
  state: text('state').notNull().default('FL'),
  zip: text('zip'),
  category: text('category'),
  phone: text('phone'),
  website: text('website'),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  osmId: text('osm_id'),
  dedupeKey: text('dedupe_key').notNull(),
  managerName: text('manager_name'),
  managerTitle: text('manager_title'),
  managerAttitude: text('manager_attitude').notNull().default('unknown'),
  payrollOffered: text('payroll_offered').notNull().default('unknown'),
  directDeposit: text('direct_deposit').notNull().default('unknown'),
  empCount: text('emp_count'),
  status: text('status').notNull().default('not_visited'),
  doNotReturn: boolean('do_not_return').notNull().default(false),
  interestLevel: text('interest_level').notNull().default('unknown'),
  opportunity: text('opportunity'),
  notes: text('notes'),
  nextFollowUpAt: ts('next_follow_up_at'),
  visitCount: integer('visit_count').notNull().default(0),
  lastVisitedAt: ts('last_visited_at'),
  lastVisitedBy: uuid('last_visited_by'),
  lastOutcome: text('last_outcome'),
  isSample: boolean('is_sample').notNull().default(false),
  createdBy: uuid('created_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const visits = pgTable('visits', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  outcome: text('outcome').notNull(),
  notes: text('notes'),
  empCount: text('emp_count'),
  followUpAt: ts('follow_up_at'),
  visitDate: text('visit_date').notNull(),
  visitedAt: ts('visited_at').notNull().defaultNow(),
  clientId: text('client_id'),
  editedAt: ts('edited_at'),
  editedBy: uuid('edited_by'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export const people = pgTable('people', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull(),
  name: text('name').notNull(),
  position: text('position'),
  relation: text('relation').notNull().default('employee'),
  status: text('status').notNull().default('interested'),
  interestLevel: text('interest_level').notNull().default('unknown'),
  contactInfo: text('contact_info'),
  wantsSignup: boolean('wants_signup').notNull().default(false),
  wantsFollowUp: boolean('wants_follow_up').notNull().default(false),
  followUpDate: text('follow_up_date'),
  notes: text('notes'),
  createdBy: uuid('created_by'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const interactions = pgTable('interactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  personId: uuid('person_id').notNull(),
  visitId: uuid('visit_id'),
  businessId: uuid('business_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  interactedOn: text('interacted_on').notNull(),
  status: text('status').notNull(),
  interestLevel: text('interest_level').notNull().default('unknown'),
  intro: boolean('intro').notNull().default(false),
  pres: boolean('pres').notNull().default(false),
  scan: boolean('scan').notNull().default(false),
  dl: boolean('dl').notNull().default(false),
  dd: boolean('dd').notNull().default(false),
  cbfb: boolean('cbfb').notNull().default(false),
  payroll: text('payroll'),
  notes: text('notes'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export const followUps = pgTable('follow_ups', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull(),
  personId: uuid('person_id'),
  visitId: uuid('visit_id'),
  employeeId: uuid('employee_id').notNull(),
  dueAt: ts('due_at').notNull(),
  reason: text('reason'),
  status: text('status').notNull().default('open'),
  completedAt: ts('completed_at'),
  completedBy: uuid('completed_by'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export const statusHistory = pgTable('status_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  visitId: uuid('visit_id'),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  note: text('note'),
  isSample: boolean('is_sample').notNull().default(false),
  changedAt: ts('changed_at').notNull().defaultNow(),
})

export const salesTerritories = pgTable('sales_territories', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  city: text('city'),
  zips: text('zips').array().notNull().default([]),
  notes: text('notes'),
  createdBy: uuid('created_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
})

export const territoryAssignments = pgTable('territory_assignments', {
  territoryId: uuid('territory_id').notNull(),
  employeeId: uuid('employee_id').notNull(),
  assignedBy: uuid('assigned_by'),
  assignedAt: ts('assigned_at').notNull().defaultNow(),
})

export const dailyGoals = pgTable('daily_goals', {
  employeeId: uuid('employee_id').notNull(),
  effectiveDate: text('effective_date').notNull(),
  goal: integer('goal').notNull(),
  setBy: uuid('set_by'),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export type Business = typeof businesses.$inferSelect
export type Employee = typeof employees.$inferSelect
export type Territory = typeof territories.$inferSelect
export type Stop = typeof stops.$inferSelect
