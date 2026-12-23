-- UCS Next 전용 테이블. public.tb_project, tb_manager 와는 분리합니다.

CREATE SCHEMA IF NOT EXISTS ucs;

CREATE TABLE IF NOT EXISTS ucs.member (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username text NOT NULL,
  password_hash text NOT NULL,
  display_name text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_username_unique UNIQUE (username)
);

CREATE TABLE IF NOT EXISTS ucs.project (
  id text PRIMARY KEY,
  year text NOT NULL,
  name text NOT NULL,
  client text NOT NULL,
  type text NOT NULL DEFAULT '',
  period text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  subtitle text NOT NULL DEFAULT '',
  site_url text NOT NULL DEFAULT '',
  view_url text NOT NULL DEFAULT '',
  thumbnail text NOT NULL DEFAULT '',
  background text NOT NULL DEFAULT '',
  main_image text NOT NULL DEFAULT '',
  sub_image text NOT NULL DEFAULT '',
  type_image text NOT NULL DEFAULT '',
  type_image_mobile text NOT NULL DEFAULT '',
  source_proj_id integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT project_year_check CHECK (year ~ '^[0-9]{4}$'),
  CONSTRAINT project_type_check CHECK (
    type IN ('WEB SITE', 'RESPONSIVE WEB', 'WEB SERVICE', 'SYSTEM', 'APP', '')
  ),
  CONSTRAINT project_source_proj_id_unique UNIQUE (source_proj_id)
);

CREATE INDEX IF NOT EXISTS project_year_period_idx ON ucs.project (year DESC, period DESC);
