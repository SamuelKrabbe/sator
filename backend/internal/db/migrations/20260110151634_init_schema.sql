-- +goose Up
-- +goose StatementBegin
CREATE TABLE users (
  id uuid PRIMARY KEY,
  email varchar(255) UNIQUE NOT NULL,
  password_hash varchar(255) NOT NULL,
  role varchar(20) NOT NULL DEFAULT 'user',
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now()
);

CREATE TABLE seeds (
  id uuid PRIMARY KEY,
  cultivar text NOT NULL,
  base_weight numeric NOT NULL DEFAULT 0.0,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now()
);

CREATE TABLE treatments (
  id uuid PRIMARY KEY,
  name text UNIQUE NOT NULL,
  weight_factor numeric NOT NULL CHECK (weight_factor >= 0),
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now()
);

CREATE TABLE seed_treatments (
  id uuid PRIMARY KEY,
  seed_id uuid NOT NULL REFERENCES seeds(id),
  treatment_id uuid NOT NULL REFERENCES treatments(id),
  weight_factor numeric NOT NULL DEFAULT 1.0,
  UNIQUE (seed_id, treatment_id)
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE seed_treatments;
DROP TABLE treatments;
DROP TABLE seeds;
DROP TABLE users;
-- +goose StatementEnd
