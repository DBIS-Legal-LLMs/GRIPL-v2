-- Prompt library ownership and per-user defaults.
-- Built-in prompts remain visible to everyone but cannot be edited or deleted.
alter table prompt
    add column owner_user_id text,
    add column is_builtin boolean not null default false;

update prompt
set is_builtin = true
where id in (0, 1);

create index idx_prompt_owner_user_id on prompt (owner_user_id);

alter table prompt_version
    add column is_fallback boolean not null default false;

-- Preserve the prompt-engineered version that was the former global default as
-- the fallback for users without a personal selection.
update prompt_version
set is_fallback = true
where is_default = true;

update prompt_version
set is_fallback = true
where prompt_id = 1
  and version_number = 2
  and not exists (select 1 from prompt_version where is_fallback = true);

-- is_default was the old instance-wide setting. Personal defaults now live in
-- user_analysis_settings, so no prompt version remains globally selected.
update prompt_version
set is_default = false
where is_default = true;

alter table user_analysis_settings
    add column default_prompt_version_id integer references prompt_version (id) on delete restrict;

create index idx_user_analysis_settings_default_prompt
    on user_analysis_settings (default_prompt_version_id);

-- The global prompt_version.is_default flag is no longer needed because
-- personal defaults live in user_analysis_settings.
drop index if exists uq_prompt_version_single_default;
alter table prompt_version
    drop column if exists is_default;
