import { Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, ArrowRight, Building2, CalendarCheck2, HeartPulse, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import { smartApi } from '../services/api';
import { HospitalHeroScene } from '../components/three/HospitalHeroScene';

export function LandingPage() {
  const [overview, setOverview] = useState<any>(null);

  useEffect(() => {
    smartApi.getPublicOverview().then(setOverview).catch(() => {});
  }, []);

  const stats = overview?.stats || { departments: 11, doctors: 3, patients: 2, labServices: 4 };

  const workflows = [
    'Patient Self-Registration',
    'Doctor Search & Slot Booking',
    'Reception Token Check-In',
    'Doctor Consultation & Rx',
    'Lab & Radiology Release',
    'Pharmacy Dispense & Billing',
    'IPD Care & Discharge',
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-sky-50/40 to-purple-50/40 text-slate-900">
      {/* Glass Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/60 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 via-cyan-500 to-violet-600 text-white shadow-md">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">MICRO360</span>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-sky-700">360° Smart Hospital OS</p>
            </div>
          </div>

          <nav className="hidden items-center gap-6 text-xs font-semibold text-slate-600 md:flex">
            <a href="#departments" className="hover:text-sky-600">Departments</a>
            <a href="#workflow" className="hover:text-sky-600">Connected Flow</a>
            <Link to="/portals" className="hover:text-sky-600">11 Portals</Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/register-patient" className="rounded-xl border border-cyan-500/40 bg-cyan-50 px-3.5 py-2 text-xs font-bold text-cyan-800 hover:bg-cyan-100">
              Register as Patient
            </Link>
            <Link to="/portals" className="rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95">
              Portal Login
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6 space-y-6"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/80 px-3.5 py-1 text-xs font-bold text-sky-700 shadow-sm">
              <ShieldCheck className="h-4 w-4 text-cyan-600" />
              Unified PostgreSQL + Socket.IO Real-Time Hospital Platform
            </span>
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl leading-[1.1]">
              One Hospital.{' '}
              <span className="bg-gradient-to-r from-sky-600 via-cyan-600 to-violet-600 bg-clip-text text-transparent">
                Every Operation.
              </span>{' '}
              Connected.
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              MICRO360 unites 11 consolidated clinical, diagnostic, emergency & IPD, administrative, finance, and patient portals over one synchronized PostgreSQL engine — connecting registration, tokens, consultations, lab & radiology results, pharmacy batches, OT suites, beds, HR, inventory, and billing in real time.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                to="/portals"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-sky-600 via-cyan-600 to-violet-600 px-6 py-3 text-sm font-bold text-white shadow-lg hover:opacity-95"
              >
                Explore 11 Portals <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/portal/patient/login"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white/90 px-5 py-3 text-sm font-bold text-slate-800 shadow-sm hover:border-sky-300"
              >
                Patient Login
              </Link>
              <Link
                to="/register-patient"
                className="inline-flex items-center gap-2 rounded-2xl border border-cyan-300 bg-cyan-50/80 px-5 py-3 text-sm font-bold text-cyan-900 hover:bg-cyan-100"
              >
                Register as Patient
              </Link>
            </div>

            {/* Live DB Animated Stats */}
            <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
              {[
                { label: 'Departments', val: stats.departments, icon: Building2, color: 'text-sky-600' },
                { label: 'Specialists', val: stats.doctors, icon: Stethoscope, color: 'text-cyan-600' },
                { label: 'Patients', val: stats.patients, icon: Users, color: 'text-violet-600' },
                { label: 'Lab Panels', val: stats.labServices, icon: Activity, color: 'text-emerald-600' },
              ].map((st) => (
                <div key={st.label} className="glass-card p-3.5">
                  <st.icon className={`h-4 w-4 ${st.color}`} />
                  <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{st.val}</p>
                  <p className="text-[11px] font-semibold text-slate-500">{st.label}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65 }}
            className="lg:col-span-6"
          >
            <Suspense fallback={<div className="glass-card flex h-[400px] items-center justify-center text-sm text-sky-700">Loading 3D Smart Hospital Campus...</div>}>
              <HospitalHeroScene />
            </Suspense>
          </motion.div>
        </div>

        {/* Departments Preview */}
        <section id="departments" className="mt-16">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900">Clinical & Diagnostic Departments</h2>
              <p className="text-xs text-slate-500">Live connected wings loaded directly from PostgreSQL</p>
            </div>
            <Link to="/portals" className="text-xs font-bold text-sky-700 hover:underline">Open Portal Hub →</Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {(overview?.departments || []).slice(0, 8).map((d: any) => (
              <div key={d.id} className="glass-card p-4 transition hover:-translate-y-0.5">
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-sky-700">{d.code} · {d.floor}</span>
                <h3 className="mt-2 font-bold text-slate-900">{d.name}</h3>
                <p className="mt-1 text-xs text-slate-500">{d.description || `${d.category} clinical services`}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Hospital Workflow Visualization */}
        <section id="workflow" className="mt-16 glass-card p-6 sm:p-8">
          <div className="mb-4 flex items-center gap-2">
            <CalendarCheck2 className="h-5 w-5 text-cyan-600" />
            <h2 className="text-xl font-extrabold text-slate-900">End-to-End Synchronized Patient Journey</h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
            {workflows.map((step, i) => (
              <div key={step} className="rounded-xl border border-sky-100 bg-white/90 p-3 text-center">
                <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-sky-600 to-cyan-500 text-xs font-extrabold text-white">
                  {i + 1}
                </span>
                <p className="mt-2 text-xs font-bold text-slate-800">{step}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-slate-200/70 bg-white/70 py-8 text-center text-xs text-slate-500">
        <p className="font-bold text-slate-700">MICRO360 – 360° Smart Hospital Management System</p>
        <p className="mt-1">Support Desk: support@micro360.demo · +91-80-4000-3600 · Real-time Clinical, Diagnostic & Administrative ERP</p>
      </footer>
    </div>
  );
}
