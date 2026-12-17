import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expiresAt').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
  ipAddress: text('ipAddress'),
  userAgent: text('userAgent'),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('accountId').notNull(),
  providerId: text('providerId').notNull(),
  userId: text('userId')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('accessToken'),
  refreshToken: text('refreshToken'),
  idToken: text('idToken'),
  accessTokenExpiresAt: timestamp('accessTokenExpiresAt'),
  refreshTokenExpiresAt: timestamp('refreshTokenExpiresAt'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('createdAt').notNull().defaultNow(),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expiresAt').notNull(),
  createdAt: timestamp('createdAt').defaultNow(),
  updatedAt: timestamp('updatedAt').defaultNow(),
})

export const teams = pgTable('teams', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  joinCode: text('join_code').notNull().unique(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const teamMembers = pgTable('team_members', {
  userId: text('user_id').primaryKey(),
  teamId: uuid('team_id').notNull(),
  role: text('role', { enum: ['member', 'lead', 'manager'] }).notNull().default('member'),
  joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
})

export const profiles = pgTable('profiles', {
  userId: text('user_id').primaryKey(),
  contactGoal: integer('contact_goal').notNull().default(20),
  salesGoal: integer('sales_goal').notNull().default(2),
  scanGoal: integer('scan_goal').notNull().default(10),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export const PLACE_STATUSES = ['new', 'visited', 'callback', 'sale', 'not_interested'] as const
export type PlaceStatus = (typeof PLACE_STATUSES)[number]

export const places = pgTable('places', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  osmId: text('osm_id'),
  name: text('name').notNull(),
  kind: text('kind', { enum: ['business', 'complex'] }).notNull().default('business'),
  category: text('category'),
  address: text('address'),
  zip: text('zip'),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  status: text('status', { enum: PLACE_STATUSES }).notNull().default('new'),
  lastVisitedAt: timestamp('last_visited_at', { withTimezone: true }),
  complexId: uuid('complex_id'),
  groupingLocked: boolean('grouping_locked').notNull().default(false),
  complexType: text('complex_type'),
  complexEvidence: text('complex_evidence'),
  confirmed: boolean('confirmed').notNull().default(false),
  officialName: boolean('official_name').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const zipScans = pgTable(
  'zip_scans',
  {
    userId: text('user_id').notNull(),
    zip: text('zip').notNull(),
    stats: jsonb('stats').notNull(),
    scannedAt: timestamp('scanned_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.zip] })],
)

export const planStops = pgTable('plan_stops', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  placeId: uuid('place_id').notNull(),
  planDate: text('plan_date').notNull(),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const OUTCOMES = ['no_contact', 'not_interested', 'callback', 'pitched', 'sale'] as const
export type Outcome = (typeof OUTCOMES)[number]

export const fieldLogs = pgTable('field_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id').notNull(),
  placeId: uuid('place_id'),
  placeName: text('place_name').notNull(),
  logDate: text('log_date').notNull(),
  contactName: text('contact_name'),
  contactRole: text('contact_role'),
  employeeCount: integer('employee_count'),
  outcome: text('outcome', { enum: OUTCOMES }).notNull(),
  isSale: boolean('is_sale').notNull().default(false),
    stage: text('stage', { enum: ['visited', 'intro', 'presentation', 'scan', 'download', 'direct_deposit'] })
      .notNull()
      .default('visited'),
  durationSeconds: integer('duration_seconds').notNull().default(0),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const dayReports = pgTable(
  'day_reports',
  {
    userId: text('user_id').notNull(),
    reportDate: text('report_date').notNull(),
    wentWell: text('went_well'),
    improve: text('improve'),
    goalsTomorrow: text('goals_tomorrow'),
    contacts: integer('contacts').notNull().default(0),
    sales: integer('sales').notNull().default(0),
    loas: integer('loas').notNull().default(0),
    totalSeconds: integer('total_seconds').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.reportDate] })],
)

export type Place = typeof places.$inferSelect
export type FieldLog = typeof fieldLogs.$inferSelect
export type DayReport = typeof dayReports.$inferSelect
export type TeamRole = (typeof teamMembers.$inferSelect)['role']
