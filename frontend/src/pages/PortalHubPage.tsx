import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowUpRight, Search, ShieldCheck } from 'lucide-react';
import { PORTALS } from '../../../shared/portals.js';

export function PortalHubPage() {
  const [search, setSearch] = useState('');
  const filtered = PORTALS.filter((p) => {
    const hay = `${p.name} ${p.category} ${p.description} ${(p.modules || []).join(' ')} ${(p.allowedRoles || []).join(' ')}`.toLowerCase();
    return !search.trim() || hay.includes(search.trim().toLowerCase());
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-sky-50/50 to-purple-50/50 px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to 3D Hospital Overview
            </Link>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
              Select a MICRO360 Hospital Portal (11 Main Portals)
            </h1>
            <p className="text-xs text-slate-600">
              11 consolidated role-locked portals unifying all clinical, emergency & IPD, diagnostics, finance, HR, inventory, OT & analytics modules over one PostgreSQL + Socket.IO core.
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter portals or modules (OT, Lab, HR...)"
              className="h-10 w-72 rounded-xl border border-slate-200 bg-white/90 pl-9 pr-3 text-xs shadow-sm focus:border-sky-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((portal, idx) => (
            <motion.div
              key={portal.key}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.03 }}
              whileHover={{ y: -4, rotateX: 2, rotateY: -2 }}
            >
              <Link
                to={`/portal/${portal.slug}/login`}
                className="glass-card group flex h-full flex-col justify-between p-5 transition hover:border-sky-300"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white"
                      style={{ backgroundColor: portal.accent }}
                    >
                      {portal.category}
                    </span>
                    <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sky-600" />
                  </div>
                  <h2 className="mt-3 text-base font-extrabold text-slate-900">{portal.name}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{portal.description}</p>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {(portal.modules || []).slice(0, 5).map((m: string) => (
                      <span key={m} className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                        {m}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] font-semibold text-slate-500">
                  <span className="inline-flex items-center gap-1 text-sky-700">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {(portal.demoAccounts || []).length > 1 ? `${portal.demoAccounts.length} Roles` : portal.role}
                  </span>
                  <span className="text-cyan-700 group-hover:underline">Open Login →</span>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
