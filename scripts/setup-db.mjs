import pg from 'pg'

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })

const statements = [
  `CREATE TABLE IF NOT EXISTS "user" (
    id text PRIMARY KEY,
    name text NOT NULL,
    email text NOT NULL UNIQUE,
    "emailVerified" boolean NOT NULL DEFAULT false,
    image text,
    "createdAt" timestamp NOT NULL DEFAULT now(),
    "updatedAt" timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS "session" (
    id text PRIMARY KEY,
    "expiresAt" timestamp NOT NULL,
    token text NOT NULL UNIQUE,
    "createdAt" timestamp NOT NULL DEFAULT now(),
    "updatedAt" timestamp NOT NULL DEFAULT now(),
    "ipAddress" text,
    "userAgent" text,
    "userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE
  )`,
  `CREATE TABLE IF NOT EXISTS "account" (
    id text PRIMARY KEY,
    "accountId" text NOT NULL,
    "providerId" text NOT NULL,
    "userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    "accessToken" text,
    "refreshToken" text,
    "idToken" text,
    "accessTokenExpiresAt" timestamp,
    "refreshTokenExpiresAt" timestamp,
    scope text,
    password text,
    "createdAt" timestamp NOT NULL DEFAULT now(),
    "updatedAt" timestamp NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS "verification" (
    id text PRIMARY KEY,
    identifier text NOT NULL,
    value text NOT NULL,
    "expiresAt" timestamp NOT NULL,
    "createdAt" timestamp DEFAULT now(),
    "updatedAt" timestamp DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS teams (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    join_code text NOT NULL UNIQUE,
    created_by text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS team_members (
    user_id text PRIMARY KEY,
    team_id uuid NOT NULL,
    role text NOT NULL DEFAULT 'member' CHECK (role IN ('member','lead','manager')),
    joined_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS team_members_team_idx ON team_members (team_id)`,
  `CREATE TABLE IF NOT EXISTS profiles (
    user_id text PRIMARY KEY,
    contact_goal integer NOT NULL DEFAULT 20,
    sales_goal integer NOT NULL DEFAULT 2,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS places (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id text NOT NULL,
    osm_id text,
    name text NOT NULL,
    kind text NOT NULL DEFAULT 'business' CHECK (kind IN ('business','complex')),
    category text,
    address text,
    zip text,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','visited','callback','sale','not_interested')),
    last_visited_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS places_user_osm_uniq ON places (user_id, osm_id)`,
  `CREATE INDEX IF NOT EXISTS places_user_zip_idx ON places (user_id, zip)`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS complex_id uuid`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS grouping_locked boolean NOT NULL DEFAULT false`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS complex_type text`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS complex_evidence text`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS confirmed boolean NOT NULL DEFAULT false`,
  `ALTER TABLE places ADD COLUMN IF NOT EXISTS official_name boolean NOT NULL DEFAULT false`,
  `CREATE INDEX IF NOT EXISTS places_complex_idx ON places (complex_id)`,
  `CREATE TABLE IF NOT EXISTS zip_scans (
    user_id text NOT NULL,
    zip text NOT NULL,
    stats jsonb NOT NULL,
    scanned_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, zip)
  )`,
  `CREATE TABLE IF NOT EXISTS plan_stops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id text NOT NULL,
    place_id uuid NOT NULL,
    plan_date text NOT NULL,
    position integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS plan_stops_uniq ON plan_stops (user_id, place_id, plan_date)`,
  `CREATE TABLE IF NOT EXISTS field_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id text NOT NULL,
    place_id uuid,
    place_name text NOT NULL,
    log_date text NOT NULL,
    contact_name text,
    contact_role text,
    employee_count integer,
    outcome text NOT NULL CHECK (outcome IN ('no_contact','not_interested','callback','pitched','sale')),
    is_sale boolean NOT NULL DEFAULT false,
    loa boolean NOT NULL DEFAULT false,
    duration_seconds integer NOT NULL DEFAULT 0,
    notes text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS field_logs_user_date_idx ON field_logs (user_id, log_date)`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'field_logs' AND column_name = 'stage') THEN
      ALTER TABLE field_logs ADD COLUMN stage text NOT NULL DEFAULT 'visited'
        CHECK (stage IN ('visited','intro','presentation','scan','download','direct_deposit'));
      UPDATE field_logs SET stage = CASE
        WHEN outcome IN ('pitched','sale') THEN 'presentation'
        WHEN outcome IN ('not_interested','callback') THEN 'intro'
        ELSE 'visited' END;
    END IF;
  END $$`,
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS scan_goal integer NOT NULL DEFAULT 10`,
  `CREATE TABLE IF NOT EXISTS day_reports (
    user_id text NOT NULL,
    report_date text NOT NULL,
    went_well text,
    improve text,
    goals_tomorrow text,
    contacts integer NOT NULL DEFAULT 0,
    sales integer NOT NULL DEFAULT 0,
    loas integer NOT NULL DEFAULT 0,
    total_seconds integer NOT NULL DEFAULT 0,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, report_date)
  )`,
]

for (const sql of statements) {
  await pool.query(sql)
  console.log('ok:', sql.trim().split('\n')[0].slice(0, 70))
}
await pool.end()
