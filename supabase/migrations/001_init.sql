create extension if not exists "pgcrypto";

create table if not exists restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  description text,
  primary_color text default '#d8b46a',
  accent_color text,
  environment_preset text default 'dark_luxury',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  unique (restaurant_id, user_id)
);

create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  name text not null,
  address text,
  created_at timestamptz not null default now()
);

create table if not exists tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  branch_id uuid references branches(id) on delete set null,
  table_number text not null,
  qr_token text unique not null default encode(gen_random_bytes(18), 'hex'),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  sort_order integer not null default 0,
  accent text,
  is_active boolean not null default true
);

create table if not exists category_translations (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references categories(id) on delete cascade,
  language_code text not null,
  name text not null,
  eyebrow text,
  unique(category_id, language_code)
);

create table if not exists menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  category_id uuid references categories(id) on delete set null,
  base_price numeric(12,2) not null check (base_price >= 0),
  currency text not null default 'TRY',
  calories integer,
  prep_time integer,
  is_available boolean not null default true,
  model_url text,
  image_url text,
  video_url text,
  created_at timestamptz not null default now()
);

create table if not exists menu_item_translations (
  id uuid primary key default gen_random_uuid(),
  menu_item_id uuid not null references menu_items(id) on delete cascade,
  language_code text not null,
  name text not null,
  description text,
  unique(menu_item_id, language_code)
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants(id) on delete cascade,
  table_id uuid references tables(id) on delete set null,
  status text not null default 'pending',
  subtotal numeric(12,2) not null,
  service_charge numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  currency text not null default 'TRY',
  instructions text,
  created_at timestamptz not null default now()
);

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  menu_item_id uuid references menu_items(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null,
  instructions text
);

alter table restaurants enable row level security;
alter table restaurant_members enable row level security;
alter table branches enable row level security;
alter table tables enable row level security;
alter table categories enable row level security;
alter table menu_items enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

create policy "public restaurant menu" on restaurants for select using (true);
create policy "member access" on restaurant_members for all using (auth.uid() = user_id);
create policy "public branches" on branches for select using (true);
create policy "public active tables" on tables for select using (is_active = true);
create policy "public categories" on categories for select using (is_active = true);
create policy "public menu" on menu_items for select using (is_available = true);

create policy "member manages orders" on orders for all using (
  exists (
    select 1 from restaurant_members rm
    where rm.restaurant_id = orders.restaurant_id
      and rm.user_id = auth.uid()
  )
);
