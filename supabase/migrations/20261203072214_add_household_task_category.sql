alter table public.household_tasks
  add column category text
  constraint household_tasks_category_length
  check (char_length(btrim(category)) between 1 and 80);

grant update (category) on public.household_tasks to authenticated;
