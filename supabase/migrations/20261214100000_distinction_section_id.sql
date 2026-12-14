-- Allow distinction_tables to bind directly to a unit section for inline book-style rendering
alter table public.distinction_tables
  add column if not exists section_id text references public.unit_sections (id) on delete set null;

create index if not exists content_tables_section_idx
  on public.content_tables (unit_id, section_id) where not is_deleted;

create index if not exists distinction_tables_section_idx
  on public.distinction_tables (unit_id, section_id) where not is_deleted;
