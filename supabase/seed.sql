insert into restaurants (name, slug, description)
values ('NOIR TABLE', 'noir-table', 'Fictional contemporary luxury dining sample')
on conflict (slug) do nothing;
