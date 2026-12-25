-- Two more places covers come from (F1.18). On their own, because a new enum value cannot be
-- used in the transaction that adds it.
alter type public.cover_source add value if not exists 'inventaire';
alter type public.cover_source add value if not exists 'hardcover';
