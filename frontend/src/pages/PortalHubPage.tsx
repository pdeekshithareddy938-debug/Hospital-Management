import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ArrowUpRight, Layers, Search, ShieldCheck } from 'lucide-react';
import { PORTALS } from '../../../shared/portals.js';
import { MAIN_PORTALS_11 } from '../data/hospitalExperienceData';

export function PortalHubPage() {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'main11' | 'all19'>('main11');

  const filtered11 = MAIN_PORTALS_11.filter(
    (p) =>
      !search.trim() ||
      `${p.name} ${p.role} ${p.oneLiner}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  const filtered19 = PORTALS.filter(
    (p) =>
      !search.trim() ||
      `${p.name} ${p.category} ${p.description} ${p.role}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#040B16] px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-7xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-300 hover:underline">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to 3D Smart Hospital Experience
            </Link>
            <h1 className="mt-2 font-editorial text-4xl font-semibold tracking-tight text-white">
              MICRO360 Portal Ecosystem ({viewMode === 'main11' ? '11 Main Portals' : 'All 19 Role Portals'})
            </h1>
            <p className="mt-1 text-xs text-slate-300">
              Role-locked portals synchronized in real time over PostgreSQL & Socket.IO.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex rounded-xl border border-white/15 bg-white/5 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('main11')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  viewMode === 'main11' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="h-3.5 w-3.5" /> 11 Main Portals
              </button>
              <button
                type="button"
                onClick={() => setViewMode('all19')}
                className={`rounded-lg px-3 py-1.5 transition ${
                  viewMode === 'all19' ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                All 19 Direct Roles
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter portals (Doctor, Lab, OT...)"
                className="h-10 w-64 rounded-xl border border-white/15 bg-white/5 pl-9 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {viewMode === 'main11' ? (
          <div className="grid auto-rows-fr grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {filtered11.map((portal, idx) => (
              <div
                key={portal.id}
                className="group flex h-full flex-col justify-between rounded-[18px] border border-slate-400/[0.22] bg-[#10182B]/[0.97] p-6 shadow-[0_12px_28px_rgba(2,6,23,0.5)] transition-all duration-200 hover:-translate-y-[3px] hover:border-slate-300/45 hover:shadow-[0_18px_36px_rgba(2,6,23,0.72)]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded-lg border border-slate-700/70 bg-slate-800/80 px-2.5 py-1 text-[12px] font-semibold"
                      style={{ color: portal.accent }}
                    >
                      Portal {String(idx + 1).padStart(2, '0')}
                    </span>
                    <ShieldCheck className="h-5 w-5 text-cyan-300" />
                  </div>
                  <h2 className="mt-4 font-editorial text-[24px] font-semibold text-white">{portal.name}</h2>
                  <p className="mt-2 text-[15px] leading-relaxed text-slate-300 sm:text-[16px]">{portal.oneLiner}</p>
                </div>

                <div className="mt-5 space-y-2.5 border-t border-slate-700/60 pt-4">
                  <Link
                    to={`/portal/${portal.primarySlug}/login`}
                    className="flex items-center justify-between text-[15px] font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    <span>Enter Portal</span>
                    <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </Link>
                  {portal.subPortals.length > 1 && (
                    <div className="flex flex-wrap gap-1.5">
                      {portal.subPortals.map((sp) => (
                        <Link
                          key={sp.slug}
                          to={`/portal/${sp.slug}/login`}
                          className="rounded-full border border-slate-600/70 bg-slate-900/80 px-2.5 py-0.5 text-[12px] text-slate-300 hover:border-cyan-300/60 hover:text-white"
                        >
                          {sp.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filtered19.map((portal, idx) => (
              <motion.div
                key={portal.key}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.02 }}
                whileHover={{ y: -4 }}
              >
                <Link
                  to={`/portal/${portal.slug}/login`}
                  className="abyss-glass group flex h-full flex-col justify-between p-5 transition hover:border-cyan-300/60"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span
                        className="rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white"
                        style={{ backgroundColor: portal.accent }}
                      >
                        {portal.category}
                      </span>
                      <ArrowUpRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-300" />
                    </div>
                    <h2 className="mt-3 text-base font-extrabold text-white">{portal.name}</h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{portal.description}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] font-semibold text-slate-300">
                    <span className="inline-flex items-center gap-1 text-cyan-300">
                      <ShieldCheck className="h-3.5 w-3.5" /> {portal.role}
                    </span>
                    <span className="text-cyan-200 group-hover:underline">Open Login →</span>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
