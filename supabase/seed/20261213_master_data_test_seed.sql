-- HEXA CORE test master data seed.
-- Safe to re-run: stable IDs and natural keys make this seed idempotent.
-- Test-only records are prefixed with TEST and do not create stock or IMEI units.

begin;

insert into public.brands (id, brand_code, brand_name, description, is_active) values
('a1000000-0000-4000-8000-000000000001','TEST-SAM','Samsung','TEST DATA - smartphone brand',true),
('a1000000-0000-4000-8000-000000000002','TEST-OPP','OPPO','TEST DATA - smartphone brand',true),
('a1000000-0000-4000-8000-000000000003','TEST-APP','Apple','TEST DATA - smartphone brand',true)
on conflict (brand_code) do update set brand_name=excluded.brand_name, description=excluded.description, is_active=true, updated_at=now();

insert into public.product_models (id, brand_id, model_code, model_name, description, is_active)
select v.id, b.id, v.model_code, v.model_name, 'TEST DATA - model family for master product testing', true
from (values
 ('a2000000-0000-4000-8000-000000000001'::uuid,'TEST-GALAXY','Galaxy A Series','TEST-SAM'),
 ('a2000000-0000-4000-8000-000000000002'::uuid,'TEST-RENO','Reno Series','TEST-OPP'),
 ('a2000000-0000-4000-8000-000000000003'::uuid,'TEST-IP15','iPhone 15 Series','TEST-APP')
) v(id,model_code,model_name,brand_code)
join public.brands b on b.brand_code=v.brand_code
on conflict (brand_id, model_code) do update
set model_name=excluded.model_name, description=excluded.description, is_active=true, updated_at=now();

insert into public.product_attributes (id, attribute_code, attribute_name, description, is_active) values
('a3000000-0000-4000-8000-000000000001','NETWORK','Network','Network connectivity for test variants',true),
('a3000000-0000-4000-8000-000000000002','RAM','RAM','Memory capacity',true),
('a3000000-0000-4000-8000-000000000003','ROM','ROM','Storage capacity',true),
('a3000000-0000-4000-8000-000000000004','COLOR','Warna','Product color',true),
('a3000000-0000-4000-8000-000000000005','WARRANTY','Garansi','Warranty coverage',true)
on conflict (attribute_code) do update
set attribute_name=excluded.attribute_name, description=excluded.description, is_active=true, updated_at=now();

insert into public.products
(id, sku, product_name, brand_id, model_id, product_type, tracking_type, unit, description, minimum_stock, is_active, sku_creation_method)
select v.id, v.sku, v.product_name, b.id, m.id, 'goods', 'imei', 'Unit',
       'TEST DATA - IMEI-tracked smartphone master product; no stock units created.',
       0, true, 'automatic'
from (values
 ('a4000000-0000-4000-8000-000000000001'::uuid,'HXA-000001','TEST - Samsung Galaxy A Series','TEST-SAM','TEST-GALAXY'),
 ('a4000000-0000-4000-8000-000000000002'::uuid,'HXA-000002','TEST - OPPO Reno Series','TEST-OPP','TEST-RENO'),
 ('a4000000-0000-4000-8000-000000000003'::uuid,'HXA-000003','TEST - Apple iPhone 15 Series','TEST-APP','TEST-IP15')
) v(id,sku,product_name,brand_code,model_code)
join public.brands b on b.brand_code=v.brand_code
join public.product_models m on m.brand_id=b.id and m.model_code=v.model_code
on conflict (sku) do update
set product_name=excluded.product_name, brand_id=excluded.brand_id, model_id=excluded.model_id,
    product_type='goods', tracking_type='imei', unit='Unit', description=excluded.description,
    is_active=true, updated_at=now();

insert into public.product_attribute_assignments (product_id, attribute_id, is_required, display_order, is_active)
select p.id, a.id, false,
       case a.attribute_code when 'RAM' then 2 when 'ROM' then 3 when 'COLOR' then 4 when 'WARRANTY' then 5 else 1 end,
       true
from public.products p
cross join public.product_attributes a
where p.sku in ('HXA-000001','HXA-000002','HXA-000003')
  and a.attribute_code in ('RAM','ROM','COLOR','WARRANTY')
on conflict (product_id, attribute_id) do update
set is_active=true, updated_at=now();

insert into public.product_variants
(id, product_id, variant_sku, variant_name, barcode, is_active, is_auto_generated)
select v.id, p.id, v.variant_sku, v.variant_name, v.barcode, true, true
from (values
 ('b1000000-0000-4000-8000-000000000001'::uuid,'HXA-000001','HXA-000001-001','5G / 8GB / 128GB / Black / Garansi Resmi 1 Tahun','2900000000001'),
 ('b1000000-0000-4000-8000-000000000002'::uuid,'HXA-000001','HXA-000001-002','5G / 8GB / 256GB / Blue / Garansi Resmi 1 Tahun','2900000000002'),
 ('b1000000-0000-4000-8000-000000000003'::uuid,'HXA-000001','HXA-000001-003','5G / 12GB / 256GB / Graphite / Garansi Resmi 1 Tahun','2900000000003'),
 ('b1000000-0000-4000-8000-000000000004'::uuid,'HXA-000002','HXA-000002-001','5G / 8GB / 128GB / Black / Garansi Resmi 1 Tahun','2900000000004'),
 ('b1000000-0000-4000-8000-000000000005'::uuid,'HXA-000002','HXA-000002-002','5G / 8GB / 256GB / Green / Garansi Resmi 1 Tahun','2900000000005'),
 ('b1000000-0000-4000-8000-000000000006'::uuid,'HXA-000002','HXA-000002-003','5G / 12GB / 256GB / Silver / Garansi Resmi 1 Tahun','2900000000006'),
 ('b1000000-0000-4000-8000-000000000007'::uuid,'HXA-000003','HXA-000003-001','5G / 128GB / Black / Garansi Resmi 1 Tahun','2900000000007'),
 ('b1000000-0000-4000-8000-000000000008'::uuid,'HXA-000003','HXA-000003-002','5G / 256GB / Blue / Garansi Resmi 1 Tahun','2900000000008'),
 ('b1000000-0000-4000-8000-000000000009'::uuid,'HXA-000003','HXA-000003-003','5G / 256GB / Pink / Garansi Resmi 1 Tahun','2900000000009')
) v(id,parent_sku,variant_sku,variant_name,barcode)
join public.products p on p.sku=v.parent_sku
on conflict (variant_sku) do update
set product_id=excluded.product_id, variant_name=excluded.variant_name,
    barcode=excluded.barcode, is_active=true, is_auto_generated=true, updated_at=now();

-- Reusable attribute values.
insert into public.product_attribute_values (attribute_id,value_code,value_name,description,is_active)
select a.id,v.value_code,v.value_name,'TEST DATA - reusable product specification',true
from public.product_attributes a
join (values
 ('RAM','RAM_8GB','8GB'),('RAM','RAM_12GB','12GB'),
 ('ROM','ROM_128GB','128GB'),('ROM','ROM_256GB','256GB'),
 ('COLOR','BLACK','Black'),('COLOR','BLUE','Blue'),('COLOR','GRAPHITE','Graphite'),
 ('COLOR','GREEN','Green'),('COLOR','SILVER','Silver'),('COLOR','PINK','Pink'),
 ('WARRANTY','OFFICIAL_1Y','Garansi Resmi 1 Tahun')
) v(attribute_code,value_code,value_name) on v.attribute_code=a.attribute_code
on conflict (attribute_id,value_code) do update
set value_name=excluded.value_name, is_active=true, updated_at=now();

-- Attach the attributes that are applicable to each SKU variant.
with variant_specs(variant_sku,attribute_code,value_code) as (
 values
 ('HXA-000001-001','RAM','RAM_8GB'),('HXA-000001-001','ROM','ROM_128GB'),('HXA-000001-001','COLOR','BLACK'),('HXA-000001-001','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000001-002','RAM','RAM_8GB'),('HXA-000001-002','ROM','ROM_256GB'),('HXA-000001-002','COLOR','BLUE'),('HXA-000001-002','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000001-003','RAM','RAM_12GB'),('HXA-000001-003','ROM','ROM_256GB'),('HXA-000001-003','COLOR','GRAPHITE'),('HXA-000001-003','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000002-001','RAM','RAM_8GB'),('HXA-000002-001','ROM','ROM_128GB'),('HXA-000002-001','COLOR','BLACK'),('HXA-000002-001','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000002-002','RAM','RAM_8GB'),('HXA-000002-002','ROM','ROM_256GB'),('HXA-000002-002','COLOR','GREEN'),('HXA-000002-002','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000002-003','RAM','RAM_12GB'),('HXA-000002-003','ROM','ROM_256GB'),('HXA-000002-003','COLOR','SILVER'),('HXA-000002-003','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000003-001','ROM','ROM_128GB'),('HXA-000003-001','COLOR','BLACK'),('HXA-000003-001','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000003-002','ROM','ROM_256GB'),('HXA-000003-002','COLOR','BLUE'),('HXA-000003-002','WARRANTY','OFFICIAL_1Y'),
 ('HXA-000003-003','ROM','ROM_256GB'),('HXA-000003-003','COLOR','PINK'),('HXA-000003-003','WARRANTY','OFFICIAL_1Y')
)
insert into public.product_variant_attribute_values
(product_id,product_variant_id,attribute_id,attribute_value_id)
select pv.product_id,pv.id,a.id,av.id
from variant_specs s
join public.product_variants pv on pv.variant_sku=s.variant_sku
join public.product_attributes a on a.attribute_code=s.attribute_code
join public.product_attribute_values av on av.attribute_id=a.id and av.value_code=s.value_code
on conflict (product_variant_id,attribute_id) do update
set attribute_value_id=excluded.attribute_value_id, product_id=excluded.product_id, updated_at=now();

insert into public.customers
(id,customer_code,customer_name,customer_type,phone,email,address,city,province,payment_term_days,credit_limit,is_active)
values
('c1000000-0000-4000-8000-000000000001','TEST-CUST-001','TEST - Pelanggan Retail 01','company','000000000001',null,'Data uji - bukan alamat nyata','Kediri','Jawa Timur',0,0,true),
('c1000000-0000-4000-8000-000000000002','TEST-CUST-002','TEST - Pelanggan Grosir 02','company','000000000002',null,'Data uji - bukan alamat nyata','Kediri','Jawa Timur',0,0,true)
on conflict (id) do update
set customer_name=excluded.customer_name, customer_type=excluded.customer_type, city=excluded.city,
    province=excluded.province, is_active=true, updated_at=now();

insert into public.suppliers
(id,supplier_code,supplier_name,supplier_type,contact_person,phone,email,address,city,province,payment_term_days,credit_limit,currency_code,is_active)
values
('d1000000-0000-4000-8000-000000000001','TEST-SUP-001','TEST - Supplier Samsung','company','TEST Contact 01','000000000011',null,'Jl. Dr. Rajiman No. 128, RT 03/RW 06, Kerten, Laweyan','Kota Surakarta','Jawa Tengah',14,0,'IDR',true),
('d1000000-0000-4000-8000-000000000002','TEST-SUP-002','TEST - Supplier OPPO','company','TEST Contact 02','000000000012',null,'Jl. Raya Bandar Lor No. 45, RT 02/RW 04, Bandar Lor, Mojoroto','Kota Kediri','Jawa Timur',14,0,'IDR',true),
('d1000000-0000-4000-8000-000000000003','TEST-SUP-003','TEST - Supplier Apple','company','TEST Contact 03','000000000013',null,'Jl. Cideng Barat No. 76, RT 05/RW 03, Cideng, Gambir','Kota Administrasi Jakarta Pusat','Daerah Khusus Ibukota Jakarta',14,0,'IDR',true)
on conflict (supplier_code) do update
set supplier_name=excluded.supplier_name, supplier_type=excluded.supplier_type,
    address=excluded.address, city=excluded.city, province=excluded.province,
    payment_term_days=14, currency_code='IDR', is_active=true, updated_at=now();

-- Primary supplier addresses for testing supplier detail and payment workflows.
with address_seed(supplier_id,address,address_label,city,province,postal_code,village_id,district_id,regency_code,province_code) as (
 values
 ('d1000000-0000-4000-8000-000000000001'::uuid,'Jl. Dr. Rajiman No. 128, RT 03/RW 06, Kerten, Laweyan','Alamat Kantor - Data Uji','Kota Surakarta','Jawa Tengah','57143','3372011009','337201','3372','33'),
 ('d1000000-0000-4000-8000-000000000002'::uuid,'Jl. Raya Bandar Lor No. 45, RT 02/RW 04, Bandar Lor, Mojoroto','Alamat Kantor - Data Uji','Kota Kediri','Jawa Timur','64114','3571011001','357101','3571','35'),
 ('d1000000-0000-4000-8000-000000000003'::uuid,'Jl. Cideng Barat No. 76, RT 05/RW 03, Cideng, Gambir','Alamat Kantor - Data Uji','Kota Administrasi Jakarta Pusat','Daerah Khusus Ibukota Jakarta','10150','3171011002','317101','3171','31')
)
update public.supplier_addresses sa
set address=seed.address,address_label=seed.address_label,city=seed.city,province=seed.province,
    postal_code=seed.postal_code,country_code='ID',village_id=seed.village_id,
    district_id=seed.district_id,regency_code=seed.regency_code,province_code=seed.province_code,
    address_type='office',is_primary=true,updated_at=now()
from address_seed seed
where sa.supplier_id=seed.supplier_id and sa.is_primary=true;

with address_seed(supplier_id,address,address_label,city,province,postal_code,village_id,district_id,regency_code,province_code) as (
 values
 ('d1000000-0000-4000-8000-000000000001'::uuid,'Jl. Dr. Rajiman No. 128, RT 03/RW 06, Kerten, Laweyan','Alamat Kantor - Data Uji','Kota Surakarta','Jawa Tengah','57143','3372011009','337201','3372','33'),
 ('d1000000-0000-4000-8000-000000000002'::uuid,'Jl. Raya Bandar Lor No. 45, RT 02/RW 04, Bandar Lor, Mojoroto','Alamat Kantor - Data Uji','Kota Kediri','Jawa Timur','64114','3571011001','357101','3571','35'),
 ('d1000000-0000-4000-8000-000000000003'::uuid,'Jl. Cideng Barat No. 76, RT 05/RW 03, Cideng, Gambir','Alamat Kantor - Data Uji','Kota Administrasi Jakarta Pusat','Daerah Khusus Ibukota Jakarta','10150','3171011002','317101','3171','31')
)
insert into public.supplier_addresses
(supplier_id,address_type,address_label,address,city,province,postal_code,country_code,is_primary,village_id,district_id,regency_code,province_code)
select seed.supplier_id,'office',seed.address_label,seed.address,seed.city,seed.province,seed.postal_code,'ID',true,
       seed.village_id,seed.district_id,seed.regency_code,seed.province_code
from address_seed seed
where not exists (
 select 1 from public.supplier_addresses sa
 where sa.supplier_id=seed.supplier_id and sa.is_primary=true
);

-- Dummy supplier bank accounts for UI/workflow testing only.
-- Account numbers are clearly marked TEST values, not usable banking details.
insert into public.supplier_bank_accounts
(id,supplier_id,bank_name,bank_branch,account_name,account_number,currency_code,is_primary,is_active,notes)
values
('d2000000-0000-4000-8000-000000000001',
 'd1000000-0000-4000-8000-000000000001',
 'BCA','Kediri','TEST - Supplier Samsung','TEST-REK-SUP-001','IDR',true,true,'TEST DATA - rekening dummy, bukan rekening pembayaran'),
('d2000000-0000-4000-8000-000000000002',
 'd1000000-0000-4000-8000-000000000002',
 'Bank Mandiri','Kediri','TEST - Supplier OPPO','TEST-REK-SUP-002','IDR',true,true,'TEST DATA - rekening dummy, bukan rekening pembayaran'),
('d2000000-0000-4000-8000-000000000003',
 'd1000000-0000-4000-8000-000000000003',
 'BRI','Kediri','TEST - Supplier Apple','TEST-REK-SUP-003','IDR',true,true,'TEST DATA - rekening dummy, bukan rekening pembayaran')
on conflict (id) do update
set supplier_id=excluded.supplier_id, bank_name=excluded.bank_name, bank_branch=excluded.bank_branch,
    account_name=excluded.account_name, account_number=excluded.account_number,
    currency_code=excluded.currency_code, is_primary=true, is_active=true,
    notes=excluded.notes, updated_at=now();

insert into public.warehouses
(id,warehouse_code,warehouse_name,address,city,province,is_active)
values
('e1000000-0000-4000-8000-000000000001','TEST-WH-001','TEST - Gudang Utama','Data uji - bukan alamat nyata','Kediri','Jawa Timur',true),
('e1000000-0000-4000-8000-000000000002','TEST-WH-002','TEST - Gudang Cabang','Data uji - bukan alamat nyata','Kediri','Jawa Timur',true)
on conflict (warehouse_code) do update
set warehouse_name=excluded.warehouse_name, city=excluded.city, province=excluded.province,
    is_active=true, updated_at=now();

commit;
