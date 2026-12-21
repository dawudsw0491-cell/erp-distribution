-- Restore canonical root product categories and include SMARTWATCH.
insert into public.product_categories (category_code, category_name, description, parent_id, is_active)
values
  ('SMARTPHONE', 'SMARTPHONE', 'Perangkat telepon pintar.', null, true),
  ('TABLET', 'TABLET', 'Perangkat komputer tablet.', null, true),
  ('SMARTWATCH', 'SMARTWATCH', 'Jam tangan pintar dan wearable watch.', null, true),
  ('AKSESORIS', 'AKSESORIS', 'Aksesori perangkat elektronik dan gadget.', null, true),
  ('KOMPUTER_DAN_LAPTOP', 'KOMPUTER DAN LAPTOP', 'Komputer, laptop, dan notebook.', null, true),
  ('NETWORKING', 'NETWORKING', 'Perangkat jaringan dan konektivitas.', null, true),
  ('KOMPONEN_ELEKTRONIK', 'KOMPONEN ELEKTRONIK', 'Komponen dan modul elektronik.', null, true)
on conflict (category_code) do update
set category_name = excluded.category_name,
    description = excluded.description,
    is_active = true,
    updated_at = now()
where product_categories.parent_id is null;
