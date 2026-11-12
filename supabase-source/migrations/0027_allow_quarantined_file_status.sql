ALTER TABLE public.files DROP CONSTRAINT IF EXISTS files_status_check;
ALTER TABLE public.files ADD CONSTRAINT files_status_check CHECK (status IN ('uploaded', 'quarantined', 'parsing', 'needs_mapping', 'parsed', 'failed'));
