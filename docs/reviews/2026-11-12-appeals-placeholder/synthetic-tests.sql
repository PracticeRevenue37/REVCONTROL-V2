-- NOT RUN ON THE PROJECT DATABASE. Disposable local PostgreSQL only; no app writes.
DO $test$
DECLARE example record; actual boolean;
BEGIN
  FOR example IN SELECT * FROM (VALUES
    ('{{ICD10}}', false), ('{{CPT2_CODE}}', false),
    ('Diagnosis {{ICD10}} and {{CPT}}', false), ('{{A}}', false),
    ('Procedure 99213', true), ('{{ICD10}} plus 25', true),
    ('{{icd10}}', true), ('{ICD10}', true), ('{{ICD-10}}', true),
    ('{{2024}}', true), ('{{2CPT}}', true), ('{{_ICD10}}', true)
  ) AS cases(input, rejected) LOOP
    actual := regexp_replace(example.input, '\{\{[A-Z][A-Z0-9_]*\}\}', '', 'g') ~ '[0-9]';
    IF actual IS DISTINCT FROM example.rejected THEN
      RAISE EXCEPTION 'Synthetic placeholder assertion failed';
    END IF;
  END LOOP;
  IF NOT (regexp_replace('{{ICD10}}', '\{\{[A-Z_]+\}\}', '', 'g') ~ '[0-9]') THEN
    RAISE EXCEPTION 'Old-rule negative control failed';
  END IF;
END $test$;