import { saveCompanyProfileAction } from "./company-actions";

type CompanyProfile = {
  company_name: string;
  legal_name: string | null;
  logo_url: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  tax_number: string | null;
};

export default function CompanyIdentityForm({ profile }: { profile: CompanyProfile | null }) {
  return (
    <form action={saveCompanyProfileAction} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Nama Usaha <span className="text-red-600">*</span>
          <input name="company_name" required maxLength={160} defaultValue={profile?.company_name ?? ""} placeholder="Nama usaha yang tampil pada invoice" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Nama Legal / Badan Usaha
          <input name="legal_name" maxLength={200} defaultValue={profile?.legal_name ?? ""} placeholder="Nama sesuai dokumen legal (opsional)" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="text-sm font-medium text-slate-700 md:col-span-2">
          URL Logo Usaha
          <input name="logo_url" type="url" defaultValue={profile?.logo_url ?? ""} placeholder="https://..." className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Gunakan URL HTTPS yang dapat diakses publik. Upload logo langsung belum diaktifkan.</span>
        </label>
        <label className="text-sm font-medium text-slate-700 md:col-span-2">
          Alamat Usaha
          <textarea name="address" rows={3} maxLength={2000} defaultValue={profile?.address ?? ""} placeholder="Alamat lengkap usaha" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Nomor Telepon
          <input name="phone" type="tel" maxLength={40} defaultValue={profile?.phone ?? ""} placeholder="Nomor kontak usaha" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Email Usaha
          <input name="email" type="email" maxLength={160} defaultValue={profile?.email ?? ""} placeholder="email@usaha.com" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Website
          <input name="website" type="url" maxLength={200} defaultValue={profile?.website ?? ""} placeholder="https://..." className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          NPWP / Identitas Pajak
          <input name="tax_number" maxLength={80} defaultValue={profile?.tax_number ?? ""} placeholder="Nomor identitas pajak (opsional)" className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-500">HEXACORE tetap dicantumkan sebagai Powered by HEXACORE.</p>
        <button type="submit" className="rounded-lg bg-[#071D36] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#102b4b]">Simpan Identitas Usaha</button>
      </div>
    </form>
  );
}
