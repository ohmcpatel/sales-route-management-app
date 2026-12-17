import pg from 'pg'

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL })

const statements = [
  `CREATE TABLE IF NOT EXISTS employees (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL,
    badge_id text,
    role text NOT NULL DEFAULT 'rep',
    password_hash text,
    daily_goal integer NOT NULL DEFAULT 5,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS app_settings (
    key text PRIMARY KEY,
    value text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS territories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id uuid NOT NULL,
    zip text NOT NULL,
    status text NOT NULL DEFAULT 'qualifying',
    boundary jsonb,
    center_lat double precision,
    center_lng double precision,
    source text,
    profile_snapshot text,
    created_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS territories_employee_idx ON territories (employee_id, status)`,
  `CREATE TABLE IF NOT EXISTS stops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    territory_id uuid NOT NULL,
    employee_id uuid NOT NULL,
    osm_id text,
    name text NOT NULL,
    category text,
    address text,
    phone text,
    website text,
    lat double precision NOT NULL,
    lng double precision NOT NULL,
    route_order integer NOT NULL DEFAULT 0,
    ai_status text NOT NULL DEFAULT 'pending',
    ai_score integer,
    ai_reason text,
    status text NOT NULL DEFAULT 'unscored',
    visit_date text,
    visited_at timestamptz,
    emp_count text,
    manager_owner text,
    notes text,
    contacts jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS stops_territory_idx ON stops (territory_id, route_order)`,
  `CREATE INDEX IF NOT EXISTS stops_employee_date_idx ON stops (employee_id, visit_date)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS stops_territory_osm_uniq ON stops (territory_id, osm_id)`,
  `INSERT INTO employees (name, badge_id, role, daily_goal)
     SELECT 'Alina Cyriac', 'CUR641', 'manager', 5
     WHERE NOT EXISTS (SELECT 1 FROM employees WHERE name = 'Alina Cyriac')`,
  `INSERT INTO employees (name, badge_id, role, daily_goal)
     SELECT 'TestEmployee', 'TEST001', 'rep', 5
     WHERE NOT EXISTS (SELECT 1 FROM employees WHERE name = 'TestEmployee')`,
]

for (const sql of statements) {
  await pool.query(sql)
  console.log('ok:', sql.trim().split('\n')[0].slice(0, 70))
}
const { rows } = await pool.query('SELECT name, role, badge_id FROM employees ORDER BY created_at')
console.log(rows)
await pool.end()
