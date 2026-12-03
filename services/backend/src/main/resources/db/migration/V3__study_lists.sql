alter table users alter column public_profile set default false;
alter table users add column public_practice_stats boolean not null default false;

create table study_lists (
  id uuid primary key,
  user_id uuid not null references users(id) on delete cascade,
  name varchar(80) not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table study_list_items (
  list_id uuid not null references study_lists(id) on delete cascade,
  problem_id integer not null references problems(id) on delete cascade,
  notes varchar(2000) not null default '',
  added_at timestamptz not null default now(),
  primary key (list_id, problem_id)
);
