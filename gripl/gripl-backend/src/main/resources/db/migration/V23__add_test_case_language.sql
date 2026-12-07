-- Stores the language detected from the BPMN element names.
-- NULL means detection has not run yet; 'und' means undetermined.
alter table evaluation_data
    add column language text,
    add column language_manually_set boolean not null default false;

-- Accept two-letter language codes, e.g. 'de' and 'en',
-- plus 'und' for models whose language cannot be determined.
alter table evaluation_data
    add constraint evaluation_data_language_format
        check (
            language is null
            or language ~ '^([a-z]{2}|und)$'
        );

-- A manual override must contain a language value.
alter table evaluation_data
    add constraint evaluation_data_manual_language_present
        check (
            not language_manually_set
            or language is not null
        );

comment on column evaluation_data.language is
    'Language code detected from BPMN element names or corrected by the user. NULL means pending; und means undetermined.';

comment on column evaluation_data.language_manually_set is
    'Protects a manually selected language from being overwritten by automatic detection.';