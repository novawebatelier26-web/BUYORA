-- BUYORA SUPABASE DATABASE SETUP
-- Run this entire file in Supabase SQL Editor after creating your project.
-- IMPORTANT: Create your first account through the BUYORA storefront, then
-- promote that account to admin using the final UPDATE statement below.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  role text not null default 'customer' check (role in ('customer','admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  category text not null,
  price numeric(12,2) not null check (price >= 0),
  image_url text,
  stock integer not null default 0 check (stock >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending','processing','shipped','delivered','cancelled')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending','paid','failed','refunded')),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  shipping_details jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  line_total numeric(12,2) not null check (line_total >= 0)
);

create index if not exists products_active_created_idx on public.products(active,created_at desc);
create index if not exists orders_user_created_idx on public.orders(user_id,created_at desc);
create index if not exists order_items_order_idx on public.order_items(order_id);

-- Create a profile automatically when a new customer registers.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Helper function used by Row Level Security policies.
create or replace function public.is_buyora_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Profiles: read own or admin" on public.profiles;
create policy "Profiles: read own or admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or public.is_buyora_admin());

-- Only administrators may update profiles. Customers cannot edit their role
-- or promote themselves to admin through the public API.
drop policy if exists "Profiles: update own or admin" on public.profiles;
drop policy if exists "Profiles: admin update only" on public.profiles;
create policy "Profiles: admin update only" on public.profiles
for update to authenticated
using (public.is_buyora_admin())
with check (public.is_buyora_admin());

drop policy if exists "Products: public read active" on public.products;
create policy "Products: public read active" on public.products
for select to anon, authenticated
using (active = true or public.is_buyora_admin());

drop policy if exists "Products: admin insert" on public.products;
create policy "Products: admin insert" on public.products
for insert to authenticated with check (public.is_buyora_admin());

drop policy if exists "Products: admin update" on public.products;
create policy "Products: admin update" on public.products
for update to authenticated using (public.is_buyora_admin()) with check (public.is_buyora_admin());

drop policy if exists "Products: admin delete" on public.products;
create policy "Products: admin delete" on public.products
for delete to authenticated using (public.is_buyora_admin());

drop policy if exists "Orders: customer read own or admin" on public.orders;
create policy "Orders: customer read own or admin" on public.orders
for select to authenticated
using (user_id = (select auth.uid()) or public.is_buyora_admin());

drop policy if exists "Orders: admin update" on public.orders;
create policy "Orders: admin update" on public.orders
for update to authenticated
using (public.is_buyora_admin()) with check (public.is_buyora_admin());

drop policy if exists "Order items: read own or admin" on public.order_items;
create policy "Order items: read own or admin" on public.order_items
for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_id and (o.user_id = (select auth.uid()) or public.is_buyora_admin())
  )
);

-- Checkout RPC: server-side price and stock validation; clients cannot set order totals.
create or replace function public.place_order(p_items jsonb, p_shipping jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_order uuid;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
begin
  if v_user is null then
    raise exception 'Please sign in before placing an order.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Your cart is empty.';
  end if;
  if coalesce(p_shipping->>'full_name','') = '' or
     coalesce(p_shipping->>'phone','') = '' or
     coalesce(p_shipping->>'address','') = '' or
     coalesce(p_shipping->>'city','') = '' or
     coalesce(p_shipping->>'province','') = '' then
    raise exception 'Please complete all delivery details.';
  end if;

  -- Validate all items and calculate authoritative totals.
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(0, (v_item->>'quantity')::integer);
    if v_qty < 1 then raise exception 'Invalid product quantity.'; end if;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and active = true
      for update;
    if not found then raise exception 'A product in your cart is unavailable.'; end if;
    if v_product.stock < v_qty then raise exception 'Not enough stock for %.', v_product.name; end if;
    v_total := v_total + (v_product.price * v_qty);
  end loop;

  insert into public.orders(user_id,total_amount,shipping_details)
  values(v_user,v_total,p_shipping)
  returning id into v_order;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and active = true
      for update;
    insert into public.order_items(order_id,product_id,product_name,unit_price,quantity,line_total)
    values(v_order,v_product.id,v_product.name,v_product.price,v_qty,v_product.price*v_qty);
    update public.products set stock = stock - v_qty, updated_at = now()
      where id = v_product.id;
  end loop;
  return v_order;
end;
$$;

revoke all on function public.place_order(jsonb,jsonb) from public;
grant execute on function public.place_order(jsonb,jsonb) to authenticated;

-- Create the public product image bucket.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('product-images','product-images',true,5242880,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true;

drop policy if exists "Product images public read" on storage.objects;
create policy "Product images public read" on storage.objects
for select to anon,authenticated using (bucket_id='product-images');

drop policy if exists "Product images admin upload" on storage.objects;
create policy "Product images admin upload" on storage.objects
for insert to authenticated with check (bucket_id='product-images' and public.is_buyora_admin());

drop policy if exists "Product images admin update" on storage.objects;
create policy "Product images admin update" on storage.objects
for update to authenticated using (bucket_id='product-images' and public.is_buyora_admin())
with check (bucket_id='product-images' and public.is_buyora_admin());

drop policy if exists "Product images admin delete" on storage.objects;
create policy "Product images admin delete" on storage.objects
for delete to authenticated using (bucket_id='product-images' and public.is_buyora_admin());

-- IMPORTANT: After you create your own BUYORA account in the storefront,
-- replace the email below with that exact email and run this statement:
-- update public.profiles
-- set role = 'admin'
-- where id = (select id from auth.users where email = 'YOUR-EMAIL@example.com');
