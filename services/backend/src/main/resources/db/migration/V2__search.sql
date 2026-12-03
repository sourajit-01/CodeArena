create index problems_text on problems using gin(to_tsvector('english',title||' '||statement));
create index contest_registrations_by_user on contest_registrations(user_id,contest_id);
create index discussions_problem_date on discussions(problem_id,created_at desc);
create index comments_discussion_date on comments(discussion_id,created_at);
create table ai_usage(id uuid primary key,user_id uuid not null references users on delete cascade,
  hint_level integer not null check(hint_level between 1 and 4), outcome varchar(16) not null, created_at timestamptz not null default now());
