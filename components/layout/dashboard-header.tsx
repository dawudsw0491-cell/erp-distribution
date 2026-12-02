"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/layout/logout-button";
import { Bell, CalendarDays, Clock3, UserRound, Users, UserPlus, ChevronDown, X, PackageCheck, ShoppingCart, ArrowDownToLine, ArrowUpFromLine, CalendarCheck } from "lucide-react";

export type DashboardNotification = { id: string; title: string; detail: string; date: string; href: string; kind: "sales" | "receipt" | "purchase" | "movement" | "opname" };
type Props = { profileName: string; roleName: string; notifications: DashboardNotification[] };
const pad = (value: number) => String(value).padStart(2, "0");

export default function DashboardHeader({profileName,roleName,notifications}:Props) {
  const router=useRouter();
  const [now,setNow]=useState<Date|null>(null);
  const [panel,setPanel]=useState<"notifications"|"datetime"|"account"|null>(null);
  const [readIds,setReadIds]=useState<string[]>([]);
  const [expandedId,setExpandedId]=useState<string|null>(null);
  const [notificationFilter,setNotificationFilter]=useState<"all"|"unread">("all");
  const unreadCount=notifications.filter(item=>!readIds.includes(item.id)).length;
  const visibleNotifications=useMemo(()=>notifications.filter(item=>notificationFilter==="all"||!readIds.includes(item.id)).slice(0,12),[notifications,notificationFilter,readIds]);
  const markRead=(id:string)=>setReadIds(previous=>previous.includes(id)?previous:[...previous,id]);
  const markAllRead=()=>setReadIds(previous=>Array.from(new Set([...previous,...notifications.map(item=>item.id)])));
  useEffect(()=>{const update=()=>setNow(new Date());update();const timer=window.setInterval(update,1000);return()=>window.clearInterval(timer);},[]);
  useEffect(()=>{const timer=window.setInterval(()=>router.refresh(),60000);return()=>window.clearInterval(timer);},[router]);
  const dateText=now?new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(now):"--";
  const timeText=now?new Intl.DateTimeFormat("id-ID",{hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(now):"--:--:--";
  const fullDateTimeText=now?new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"2-digit",month:"long",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:false,timeZone:"Asia/Jakarta"}).format(now)+" WIB":"Tanggal dan waktu belum tersedia";
  const shortName=profileName.trim()||"Pengguna";
  const close=()=>setPanel(null);
  return (
    <header className="hexa-dashboard-header relative z-40 overflow-visible px-5 py-4 md:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex items-center gap-3">
          <div className="hexa-dashboard-title-mark" aria-hidden="true" />
          <div className="min-w-0">
            <h1 className="hexa-dashboard-title text-lg font-extrabold uppercase tracking-tight">DASHBOARD</h1>
            <p className="mt-1 text-xs font-medium text-[#D6E5EF]">Monitoring operasional, persediaan, dan kinerja penjualan HEXA CORE.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="relative order-3">
            <button type="button" onClick={()=>{const opening=panel!=="notifications";setPanel(opening?"notifications":null);if(opening)router.refresh();}} aria-expanded={panel==="notifications"} aria-label="Buka notifikasi aktivitas operasional" className="hexa-toolbar-button hexa-toolbar-notification relative flex h-10 w-10 items-center justify-center rounded-xl text-white transition active:scale-95">
              <Bell size={18}/>{unreadCount>0&&<span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#08C5E8] px-1 text-[9px] font-extrabold text-[#071D36]">{unreadCount>9?"9+":unreadCount}</span>}
            </button>
            {panel==="notifications"&&<div className="absolute right-0 top-full z-[90] mt-2 w-[min(92vw,390px)] overflow-hidden rounded-xl border border-[#D8E3EC] bg-white text-[#071D36] shadow-2xl">
              <div className="flex items-center justify-between bg-[#071D36] px-4 py-3 text-white"><div><p className="text-sm font-bold">Kotak Masuk Aktivitas</p><p className="text-[11px] text-slate-300">{unreadCount} aktivitas belum dibaca · riwayat transaksi & operasional</p></div><button type="button" onClick={close} aria-label="Tutup notifikasi" className="rounded-md p-1 hover:bg-white/10"><X size={16}/></button></div>
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2"><div className="flex gap-1"><button type="button" onClick={()=>setNotificationFilter("all")} className={"rounded-lg px-3 py-1.5 text-[11px] font-bold "+(notificationFilter==="all"?"bg-[#EAF3F8] text-[#0756A5]":"text-slate-500 hover:bg-slate-50")}>Semua</button><button type="button" onClick={()=>setNotificationFilter("unread")} className={"rounded-lg px-3 py-1.5 text-[11px] font-bold "+(notificationFilter==="unread"?"bg-[#EAF3F8] text-[#0756A5]":"text-slate-500 hover:bg-slate-50")}>Belum dibaca</button></div><button type="button" onClick={markAllRead} disabled={unreadCount===0} className="text-[10px] font-bold text-[#0756A5] disabled:text-slate-300">Tandai semua dibaca</button></div>
              <div className="max-h-[420px] overflow-y-auto">{visibleNotifications.length===0?<p className="p-6 text-center text-sm text-slate-500">{notificationFilter==="unread"?"Tidak ada aktivitas yang belum dibaca.":"Belum ada aktivitas terbaru."}</p>:visibleNotifications.map(item=>{const Icon=item.kind==="sales"?ShoppingCart:item.kind==="receipt"?ArrowDownToLine:item.kind==="movement"?(item.title.includes("barang keluar")?ArrowUpFromLine:ArrowDownToLine):item.kind==="opname"?CalendarCheck:PackageCheck;const isRead=readIds.includes(item.id);const isExpanded=expandedId===item.id;return <div key={item.id} className={"border-b border-slate-100 "+(!isRead?"bg-[#F3F9FC]":"bg-white")}><button type="button" onClick={()=>{setExpandedId(isExpanded?null:item.id);markRead(item.id);}} aria-expanded={isExpanded} className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#EAF3F8]"><span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF3F8] text-[#0756A5]"><Icon size={16}/></span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="block truncate text-xs font-bold text-[#071D36]">{item.title}</span>{!isRead&&<span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0799B8]"/>}</span><span className="mt-0.5 block text-xs font-semibold text-[#36536D]">{item.detail}</span><time className="mt-1 block text-[10px] font-semibold text-[#536B82]">{new Date(item.date).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"})}</time></span><ChevronDown size={14} className={"mt-2 shrink-0 text-slate-400 transition-transform "+(isExpanded?"rotate-180":"")}/></button>{isExpanded&&<div className="hexa-notification-detail ml-14 mr-4 mb-3 px-0 py-2 text-left text-[11px]"><p className="hexa-notification-detail-title font-extrabold">Rincian aktivitas</p><p className="hexa-notification-detail-body mt-1 font-semibold leading-relaxed">{item.detail}</p><p className="hexa-notification-detail-meta mt-2 text-[10px] font-bold">Dicatat: {new Date(item.date).toLocaleString("id-ID",{dateStyle:"full",timeStyle:"short",timeZone:"Asia/Jakarta"})} WIB</p></div>}</div>;})}</div>
              <div className="bg-[#F7FAFC] px-4 py-2 text-[10px] text-slate-500">Klik aktivitas untuk membaca rincian. Tidak ada pengalihan halaman.</div>
            </div>}
          </div>
          <div className="relative order-1">
            <button type="button" onClick={()=>setPanel(panel==="account"?null:"account")} aria-expanded={panel==="account"} className="hexa-toolbar-account flex h-[42px] items-center gap-2 rounded-xl px-3 text-left text-white transition active:scale-[.98]"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0879C9] text-white"><UserRound size={16}/></span><span className="min-w-[82px] leading-tight"><span className="block max-w-[125px] truncate text-[10px] font-bold">{shortName}</span><span className="block text-[10px] font-semibold text-[#B9D8EC]">{roleName}</span></span><ChevronDown size={14} className={"transition-transform "+(panel==="account"?"rotate-180":"")}/></button>
            {panel==="account"&&<div className="absolute right-0 top-full z-[90] mt-2 w-60 overflow-hidden rounded-xl border border-[#D8E3EC] bg-white py-1 text-[#071D36] shadow-2xl"><div className="border-b border-slate-100 px-4 py-3"><p className="text-xs font-extrabold text-[#071D36]">{shortName}</p><p className="text-[11px] font-semibold text-[#36536D]">{roleName}</p></div><Link href="/users" onClick={close} className="flex items-center gap-2 px-4 py-3 text-xs font-semibold hover:bg-[#F2F7FA]"><Users size={15} className="text-[#0756A5]"/>Kelola User & Role</Link><Link href="/users/new" onClick={close} className="flex items-center gap-2 px-4 py-3 text-xs font-semibold hover:bg-[#F2F7FA]"><UserPlus size={15} className="text-[#0799B8]"/>Tambah User</Link><div className="px-3 pb-3"><LogoutButton/></div></div>}
          </div>
          <div className="relative order-2">
            <div aria-label={`Tanggal dan waktu: ${fullDateTimeText}`} className="hexa-toolbar-datetime pointer-events-none flex min-h-[42px] select-none items-center gap-3">
              <span className="flex items-center gap-2"><CalendarDays size={16}/><span className="text-xs font-bold">{dateText}</span></span>
              <span className="h-5 w-px bg-[#6D91AD]/60"/>
              <span className="flex items-center gap-2"><Clock3 size={16}/><span className="text-xs font-bold tabular-nums">{timeText}</span><span className="text-[10px] font-semibold">WIB</span></span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
