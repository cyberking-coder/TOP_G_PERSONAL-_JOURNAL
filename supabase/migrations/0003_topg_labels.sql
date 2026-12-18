-- TOPG playbook: the "SMT pair" screenshot label becomes "LTF confirmation".
-- Safe to run more than once.
alter table public.screenshots drop constraint if exists screenshots_label_check;
update public.screenshots set label = 'LTF confirmation' where label = 'SMT pair';
alter table public.screenshots
  add constraint screenshots_label_check
  check (label in ('HTF', 'MTA', 'LTF confirmation', 'Entry TF', 'Management', 'Other'));
