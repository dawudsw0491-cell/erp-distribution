import ProductBackButton from "@/app/products/product-back-button";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import ErpSidebar from "@/components/layout/erp-sidebar";
import { getAuthorizationContext } from "@/lib/auth/authorization";
import SalesOrderForm from "./sales-order-form";
import SalesStockRealtime from "./sales-stock-realtime";

export const instant = false;

export const metadata={title:"Buat Penjualan | HEXA CORE ERP"};
export default async function NewSalesPage({searchParams}:{searchParams:Promise<{error?:string}>}) {
 await connection();
 const notice=await searchParams;
 const {supabase,user,profile,authorized}=await getAuthorizationContext("sales.create");
 if(!user) redirect("/login");
 if(!profile||!authorized) redirect("/sales?error=permission_denied");
 const [customers,warehouses,products,variants,balances]=await Promise.all([
  supabase.from("customers").select("id,customer_code,customer_name").eq("is_active",true).order("customer_name"),
  supabase.from("warehouses").select("id,warehouse_code,warehouse_name").eq("is_active",true).order("warehouse_name"),
  supabase.from("products").select("id,product_name,tracking_type").eq("is_active",true).eq("product_type","goods"),
  supabase.from("product_variants").select("id,product_id,variant_sku,variant_name").eq("is_active",true).order("variant_sku"),
  supabase.from("inventory_balances").select("product_variant_id,warehouse_id,available_quantity")
 ]);
 if(customers.error||warehouses.error||products.error||variants.error||balances.error){
  console.error("Sales master data load failed",{customers:customers.error,warehouses:warehouses.error,products:products.error,variants:variants.error,balances:balances.error});
  return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-8"><div className="rounded-xl border border-red-200 bg-white p-5 text-sm text-red-700">Form penjualan tidak dapat dimuat lengkap karena data master gagal dibaca. Tidak ada transaksi yang dibuat.</div></main></div>;
 }
 const productMap=new Map((products.data??[]).map(p=>[p.id,p]));
 const stockByVariant=new Map<string,Record<string,{available:number}>>();
 for(const row of balances.data??[]){const map=stockByVariant.get(row.product_variant_id)??{};map[row.warehouse_id]={available:Number(row.available_quantity??0)};stockByVariant.set(row.product_variant_id,map);}
 const items=(variants.data??[]).flatMap(v=>{const p=productMap.get(v.product_id);return p?[{id:v.id,variant_sku:v.variant_sku,variant_name:v.variant_name,product_name:p.product_name,tracking_type:p.tracking_type,stockByWarehouse:stockByVariant.get(v.id)??{}}]:[];});
 const serializedVariantIds=items.filter(item=>item.tracking_type==="serial"||item.tracking_type==="imei").map(item=>item.id);
 const unitsResult=serializedVariantIds.length?await supabase.from("product_units").select("id,product_variant_id,warehouse_id,unit_code,product_unit_identifiers(identifier_type,identifier_value)").eq("unit_status","available").not("warehouse_id","is",null).in("product_variant_id",serializedVariantIds).order("unit_code"): {data:[],error:null};
 if(unitsResult.error){console.error("Sales serialized unit lookup failed:",unitsResult.error);return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-8"><div className="rounded-xl border border-red-200 bg-white p-5 text-sm text-red-700">Data unit serial/IMEI gagal dimuat. Form penjualan tidak dilanjutkan.</div></main></div>;}
 const unitsByVariant=new Map<string,Record<string,Array<{id:string;unit_code:string;identifier:string}>>>();
 for(const unit of unitsResult.data??[]){const identifiers=(unit.product_unit_identifiers??[]).filter(identifier=>identifier.identifier_type==="IMEI_1"||identifier.identifier_type==="IMEI_2"||identifier.identifier_type==="SERIAL_NUMBER").sort((a,b)=>{const order=(type:string)=>type==="IMEI_1"?0:type==="IMEI_2"?1:2;return order(a.identifier_type)-order(b.identifier_type);}).map(identifier=>identifier.identifier_value.trim()).filter(Boolean);const product=productMap.get(items.find(item=>item.id===unit.product_variant_id)?.id??"");const isImei=product?.tracking_type==="imei";const identity=identifiers.join(" / ");if(isImei&&!identity)continue;const map=unitsByVariant.get(unit.product_variant_id)??{};const list=map[unit.warehouse_id]??[];list.push({id:unit.id,unit_code:unit.unit_code,identifier:identity||unit.unit_code});map[unit.warehouse_id]=list;unitsByVariant.set(unit.product_variant_id,map);}
 const itemsWithUnits=items.map(item=>({...item,unitsByWarehouse:unitsByVariant.get(item.id)??{}}));
 return <div className="min-h-screen bg-slate-100 md:flex"><ErpSidebar activePath="/sales"/><main className="hexa-sales-module min-w-0 flex-1 p-4 md:p-8"><div className="mx-auto max-w-6xl space-y-5"><div><div className="hexa-submodule-title-row"><ProductBackButton href="/sales" label="Kembali ke Penjualan" /><h1 className="hexa-primary-title hexa-page-title text-2xl font-bold text-slate-900">Buat Penjualan</h1></div><p className="mt-1 text-sm text-slate-600">Catat pelanggan, warehouse, dan detail produk.</p></div>{notice.error&&<p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Draft tidak tersimpan. Periksa kembali data penjualan ({notice.error}).</p>}<SalesStockRealtime/><SalesOrderForm customers={customers.data??[]} warehouses={warehouses.data??[]} variants={itemsWithUnits}/></div></main></div>;
}
