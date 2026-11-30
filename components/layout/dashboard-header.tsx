"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import LogoutButton from "@/components/layout/logout-button";
import { Bell, CalendarDays, Clock3, UserRound, Users, UserPlus, ChevronDown, X, PackageCheck, ShoppingCart, ArrowDownToLine, CalendarCheck } from "lucide-react";

export type DashboardNotification = { id: string; title: string; detail: string; date: string; href: string; kind: "sales" | "receipt" | "purchase" | "movement" | "opname" };
type Props = { profileName: string; roleName: string; notifications: DashboardNotification[] };
const pad = (value: number) => String(value).padStart(2, "0");

function AnalogClock({ now }: { now: Date }) {
  const hour = (now.getHours() % 12) * 30 + now.getMinutes() * .5;
  const minute = now.getMinutes() * 6;
  const second = now.getSeconds() * 6;
  return <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-full border border-[#B9D8EC] bg-white shadow-inner">
    <svg viewBox="0 0 160 160" className="h-40 w-40" role="img" aria-label="Jam analog">
      <circle cx="80" cy="80" r="73" fill="#F7FAFC" stroke="#D8E3EC" strokeWidth="2"/>
      {Array.from({length:12},(_,i)=>{const a=(i*30-90)*Math.PI/180;return <g key={i}><line x1={80+Math.cos(a)*62} y1={80+Math.sin(a)*62} x2={80+Math.cos(a)*68} y2={80+Math.sin(a)*68} stroke="#0756A5" strokeWidth="2.5" strokeLinecap="round"/><text x={80+Math.cos(a)*51} y={80+Math.sin(a)*51+3.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#071D36">{i||12}</text></g>;})}
      <line x1="80" y1="80" x2="80" y2="42" stroke="#071D36" strokeWidth="5" strokeLinecap="round" transform={"rotate("+hour+" 80 80)"}/>
      <line x1="80" y1="84" x2="80" y2="29" stroke="#0756A5" strokeWidth="3.2" strokeLinecap="round" transform={"rotate("+minute+" 80 80)"}/>
      <line x1="80" y1="88" x2="80" y2="22" stroke="#08C5E8" strokeWidth="1.5" strokeLinecap="round" transform={"rotate("+second+" 80 80)"}/>
      <circle cx="80" cy="80" r="4" fill="#08C5E8"/>
    </svg>
  </div>;
}

function CalendarPanel({ now }: { now: Date }) {
  const [month,setMonth]=useState(new Date(now.getFullYear(),now.getMonth(),1));
  const firstDay=new Date(month.getFullYear(),month.getMonth(),1).getDay();
  const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
  const label=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(month);
  const today=now.getFullYear()+"-"+pad(now.getMonth()+1)+"-"+pad(now.getDate());
  return <div className="w-[min(286px,calc(100vw-2rem))] rounded-xl border border-[#D8E3EC] bg-white p-4 text-[#071D36] shadow-xl">
    <div className="mb-3 flex items-center justify-between"><button type="button" aria-label="Bulan sebelumnya" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))} className="rounded-lg px-2 py-1 text-[#0756A5] hover:bg-[#EAF3F8]">‹</button><strong className="text-sm capitalize">{label}</strong><button type="button" aria-label="Bulan berikutnya" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))} className="rounded-lg px-2 py-1 text-[#0756A5] hover:bg-[#EAF3F8]">›</button></div>
    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-500">{["Min","Sen","Sel","Rab","Kam","Jum","Sab"].map(d=><span key={d} className="py-1">{d}</span>)}{Array.from({length:firstDay},(_,i)=><span key={"empty"+i}/>)}{Array.from({length:count},(_,i)=>{const day=i+1,key=month.getFullYear()+"-"+pad(month.getMonth()+1)+"-"+pad(day);return <span key={day} className={"rounded-lg py-2 text-xs "+(key===today?"bg-[#0756A5] font-bold text-white":"text-[#071D36]")}>{day}</span>;})}</div>
    <p className="mt-3 flex items-center gap-2 text-[11px] font-medium text-slate-500"><CalendarCheck size={13} className="text-[#0799B8]"/> Kalender · WIB</p>
  </div>;
}

export default function DashboardHeader({profileName,roleName,notifications}:Props) {
  const router=useRouter();
  const [now,setNow]=useState<Date|null>(null);
  const [panel,setPanel]=useState<"notifications"|"calendar"|"clock"|"account"|null>(null);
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
  const shortName=profileName.trim()||"Pengguna";
  const close=()=>setPanel(null);
  return <header className="hexa-dashboard-header relative px-5 py-4 md:px-8">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="relative">
        <button type="button" onClick={()=>{const opening=panel!=="notifications";setPanel(opening?"notifications":null);if(opening)router.refresh();}} aria-expanded={panel==="notifications"} aria-label="Buka notifikasi aktivitas operasional" className="hexa-toolbar-button hexa-toolbar-notification relative flex h-10 w-10 items-center justify-center rounded-xl text-white transition active:scale-95"><Bell size={18}/>{unreadCount>0&&<span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#08C5E8] px-1 text-[9px] font-extrabold text-[#071D36]">{unreadCount>9?"9+":unreadCount}</span>}</button>
        {panel==="notifications"&&<div className="absolute right-0 top-full z-[90] mt-2 w-[min(92vw,390px)] overflow-hidden rounded-xl border border-[#D8E3EC] bg-white text-[#071D36] shadow-2xl">
          <div className="flex items-center justify-between bg-[#071D36] px-4 py-3 text-white"><div><p className="text-sm font-bold">Kotak Masuk Aktivitas</p><p className="text-[11px] text-slate-300">{unreadCount} aktivitas belum dibaca · riwayat transaksi & operasional</p></div><button type="button" onClick={close} aria-label="Tutup notifikasi" className="rounded-md p-1 hover:bg-white/10"><X size={16}/></button></div>
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2"><div className="flex gap-1"><button type="button" onClick={()=>setNotificationFilter("all")} className={"rounded-lg px-3 py-1.5 text-[11px] font-bold "+(notificationFilter==="all"?"bg-[#EAF3F8] text-[#0756A5]":"text-slate-500 hover:bg-slate-50")}>Semua</button><button type="button" onClick={()=>setNotificationFilter("unread")} className={"rounded-lg px-3 py-1.5 text-[11px] font-bold "+(notificationFilter==="unread"?"bg-[#EAF3F8] text-[#0756A5]":"text-slate-500 hover:bg-slate-50")}>Belum dibaca</button></div><button type="button" onClick={markAllRead} disabled={unreadCount===0} className="text-[10px] font-bold text-[#0756A5] disabled:text-slate-300">Tandai semua dibaca</button></div>
          <div className="max-h-[420px] overflow-y-auto">{visibleNotifications.length===0?<p className="p-6 text-center text-sm text-slate-500">{notificationFilter==="unread"?"Tidak ada aktivitas yang belum dibaca.":"Belum ada aktivitas terbaru."}</p>:visibleNotifications.map(item=>{const Icon=item.kind==="sales"?ShoppingCart:item.kind==="receipt"?ArrowDownToLine:item.kind==="movement"?ArrowDownToLine:item.kind==="opname"?CalendarCheck:PackageCheck;const isRead=readIds.includes(item.id);const isExpanded=expandedId===item.id;return <div key={item.id} className={"border-b border-slate-100 "+(!isRead?"bg-[#F3F9FC]":"bg-white")}><button type="button" onClick={()=>{setExpandedId(isExpanded?null:item.id);markRead(item.id);}} aria-expanded={isExpanded} className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#EAF3F8]"><span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF3F8] text-[#0756A5]"><Icon size={16}/></span><span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="block truncate text-xs font-bold text-[#071D36]">{item.title}</span>{!isRead&&<span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0799B8]"/>}</span><span className="mt-0.5 block text-xs text-slate-600">{item.detail}</span><time className="mt-1 block text-[10px] text-slate-400">{new Date(item.date).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"})}</time></span><ChevronDown size={14} className={"mt-2 shrink-0 text-slate-400 transition-transform "+(isExpanded?"rotate-180":"")}/></button>{isExpanded&&<div className="ml-14 mr-4 mb-3 rounded-lg bg-white px-3 py-3 text-[11px] text-slate-600 shadow-sm"><p className="font-bold text-[#071D36]">Rincian aktivitas</p><p className="mt-1">{item.detail}</p><p className="mt-2 text-[10px] text-slate-400">Dicatat: {new Date(item.date).toLocaleString("id-ID",{dateStyle:"full",timeStyle:"short",timeZone:"Asia/Jakarta"})} WIB</p><p className="mt-2 font-semibold text-[#0799B8]">Aktivitas dibaca · tidak berpindah halaman</p></div>}</div>;})}</div>
          <div className="bg-[#F7FAFC] px-4 py-2 text-[10px] text-slate-500">Klik satu aktivitas untuk membaca rincian. Daftar ini tidak mengalihkan ke modul lain.</div>
        </div>}
      </div>
      <div className="relative">
        <button type="button" onClick={()=>setPanel(panel==="account"?null:"account")} aria-expanded={panel==="account"} className="hexa-toolbar-account flex items-center gap-2 rounded-xl px-3 py-2 text-left text-white transition active:scale-[.98]"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0879C9] text-white"><UserRound size={18}/></span><span className="min-w-[82px] leading-tight"><span className="block max-w-[125px] truncate text-[10px] font-bold">{shortName}</span><span className="block text-[10px] font-semibold text-[#B9D8EC]">{roleName}</span></span><ChevronDown size={14} className={"transition-transform "+(panel==="account"?"rotate-180":"")}/></button>
        {panel==="account"&&<div className="absolute right-0 top-full z-[90] mt-2 w-60 overflow-hidden rounded-xl border border-[#D8E3EC] bg-white py-1 text-[#071D36] shadow-2xl"><div className="border-b border-slate-100 px-4 py-3"><p className="text-xs font-bold">{shortName}</p><p className="text-[11px] text-slate-500">Role aktif: {roleName}</p></div><Link href="/users" onClick={close} className="flex items-center gap-2 px-4 py-3 text-xs font-semibold hover:bg-[#F2F7FA]"><Users size={15} className="text-[#0756A5]"/>Kelola akun dan role</Link><Link href="/users/new" onClick={close} className="flex items-center gap-2 px-4 py-3 text-xs font-semibold hover:bg-[#F2F7FA]"><UserPlus size={15} className="text-[#0799B8]"/>Buat akun / role baru</Link><p className="px-4 pb-2 text-[10px] leading-4 text-slate-500">Untuk berganti akun, keluar dari sesi ini lalu masuk dengan kredensial akun lain. Role dikelola melalui administrasi pengguna.</p><div className="px-3 pb-3"><LogoutButton/></div></div>}
      </div>
    </div>
      <div className="min-w-0 flex items-center gap-3"><div className="hexa-dashboard-title-mark" aria-hidden="true"/><div><h1 className="hexa-dashboard-title text-lg font-extrabold uppercase tracking-tight">DASHBOARD</h1><p className="mt-0.5 text-xs font-medium text-[#D6E5EF]">Monitoring operasional, persediaan, dan kinerja penjualan HEXA CORE.</p></div></div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><button type="button" onClick={()=>setPanel(panel==="calendar"?null:"calendar")} aria-expanded={panel==="calendar"} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-[#071D36] shadow-sm transition hover:bg-[#EAF3F8] active:scale-95"><CalendarDays size={17} className="text-[#0756A5]"/><span className="text-xs font-bold">{dateText}</span></button>{panel==="calendar"&&now&&<div className="absolute right-0 top-full z-[70] mt-2"><CalendarPanel now={now}/></div>}</div>
        <div className="relative"><button type="button" onClick={()=>setPanel(panel==="clock"?null:"clock")} aria-expanded={panel==="clock"} className="flex items-center gap-2 rounded-xl px-2 py-2 text-white transition hover:bg-white/10 active:scale-95"><Clock3 size={16} className="text-[#08C5E8]"/><span className="text-xs font-bold tabular-nums">{timeText}</span><span className="text-[10px] font-semibold text-[#B9D8EC]">WIB</span></button>{panel==="clock"&&now&&<div className="absolute right-0 top-full z-[70] mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[#D8E3EC] bg-white p-4 text-center text-[#071D36] shadow-2xl"><AnalogClock now={now}/><p className="mt-3 text-lg font-extrabold tabular-nums">{timeText} WIB</p><p className="text-[11px] text-slate-500">Waktu Indonesia Barat</p></div>}</div>
      </div
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative"><button type="button" onClick={()=>setPanel(panel==="calendar"?null:"calendar")} aria-expanded={panel==="calendar"} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-[#071D36] shadow-sm transition hover:bg-[#EAF3F8] active:scale-95"><CalendarDays size={17} className="text-[#0756A5]"/><span className="text-xs font-bold">{dateText}</span></button>{panel==="calendar"&&now&&<div className="absolute right-0 top-full z-[70] mt-2"><CalendarPanel now={now}/></div>}</div>
        <div className="relative"><button type="button" onClick={()=>setPanel(panel==="clock"?null:"clock")} aria-expanded={panel==="clock"} className="flex items-center gap-2 rounded-xl px-2 py-2 text-white transition hover:bg-white/10 active:scale-95"><Clock3 size={16} className="text-[#08C5E8]"/><span className="text-xs font-bold tabular-nums">{timeText}</span><span className="text-[10px] font-semibold text-[#B9D8EC]">WIB</span></button>{panel==="clock"&&now&&<div className="absolute right-0 top-full z-[70] mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[#D8E3EC] bg-white p-4 text-center text-[#071D36] shadow-2xl"><AnalogClock now={now}/><p className="mt-3 text-lg font-extrabold tabular-nums">{timeText} WIB</p><p className="text-[11px] text-slate-500">Waktu Indonesia Barat</p></div>}</div>
      </div>
    </div>
  </header>;
}
