import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  Cross,
  Menu,
  Moon,
  Phone,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { Modal } from '../components/ui';

const PUBLIC_NAV = [
  { label: 'Home', path: '/' },
  { label: 'About', path: '/about' },
  { label: 'Departments', path: '/departments' },
  { label: 'Doctors', path: '/doctors' },
  { label: 'Services', path: '/services' },
  { label: 'Health Packages', path: '/health-packages' },
  { label: 'Emergency', path: '/emergency-services' },
  { label: 'Contact', path: '/contact' },
];

const QUICK_PAGES = [
  { label: 'About Hospital', path: '/about' },
  { label: 'Hospital Leadership', path: '/leadership' },
  { label: 'Medical Specialities', path: '/specialities' },
  { label: 'Facilities', path: '/facilities' },
  { label: 'Online Appointment Booking', path: '/appointments/book' },
  { label: 'Patient Portal', path: '/patient-portal' },
  { label: 'Insurance Information', path: '/insurance' },
  { label: 'Blood Bank', path: '/blood-bank' },
  { label: 'Health Checkups', path: '/health-checkups' },
  { label: 'Patient Feedback', path: '/feedback' },
  { label: 'Careers', path: '/careers' },
  { label: 'News and Updates', path: '/news' },
];

export function PublicLayout() {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [showAnnouncement, setShowAnnouncement] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState('');

  const filteredLinks = [...PUBLIC_NAV, ...QUICK_PAGES].filter((item) =>
    item.label.toLowerCase().includes(searchText.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#171717] dark:bg-[#0B1320] dark:text-slate-100">
      {/* Top Announcement Bar (Inspired by reference site utility strip) */}
      {showAnnouncement && (
        <aside
          aria-label="Hospital emergency announcement"
          className="border-b border-[#E8EAED] bg-[#F7F8FA] px-4 py-2 text-xs dark:border-slate-800 dark:bg-[#0F1E33]"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-md bg-[#2563EB] px-2 py-0.5 text-[11px] font-semibold text-white">
                24/7 Emergency
              </span>
              <span className="text-[#626A73] dark:text-slate-300">
                MICRO360 Multi-Speciality Trauma & Cardiac Care — Synthetic Sample Hospital Portal
              </span>
              <Link
                to="/appointments/book"
                className="font-semibold text-[#2563EB] hover:underline"
              >
                Book Appointment →
              </Link>
            </div>
            <div className="flex items-center gap-3">
              <a
                href="tel:+918003609111"
                className="inline-flex items-center gap-1 font-medium text-[#171717] dark:text-slate-200"
              >
                <Phone className="h-3.5 w-3.5 text-[#0F766E]" />
                +91 800-360-9111
              </a>
              <button
                type="button"
                onClick={() => setShowAnnouncement(false)}
                className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Dismiss announcement"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Sticky 72px Header */}
      <header className="sticky top-0 z-[1100] h-[72px] border-b border-[#E8EAED] bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-[#0B1320]/95">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2563EB]/20 bg-[#2563EB]/10 text-[#2563EB]">
              <Cross className="h-5 w-5 stroke-[2.5]" />
            </div>
            <div>
              <p className="text-base font-bold tracking-tight text-[#171717] dark:text-white leading-none">
                MICRO360
              </p>
              <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                360° Hospital ERP
              </p>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Public navigation">
            {PUBLIC_NAV.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#F7F8FA] font-semibold text-[#2563EB] dark:bg-slate-800 dark:text-blue-400'
                      : 'text-[#171717] hover:bg-[#F7F8FA] hover:text-[#2563EB] dark:text-slate-200 dark:hover:bg-slate-800'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8EAED] text-[#626A73] hover:bg-[#F7F8FA] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Search hospital website"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8EAED] text-[#626A73] hover:bg-[#F7F8FA] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle light or dark theme"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              to="/login"
              className="hidden sm:inline-flex h-9 items-center rounded-lg border border-[#E8EAED] bg-white px-3.5 text-[13px] font-medium text-[#171717] hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-[#0F1E33] dark:text-white dark:hover:bg-slate-800"
            >
              Portal Login
            </Link>

            <Link
              to="/appointments/book"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 text-[13px] font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
            >
              <span>Book Visit</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenu((prev) => !prev)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8EAED] lg:hidden dark:border-slate-700"
              aria-label="Open navigation menu"
            >
              {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenu && (
          <div className="border-b border-[#E8EAED] bg-white px-4 py-4 lg:hidden dark:border-slate-800 dark:bg-[#0B1320]">
            <div className="grid grid-cols-2 gap-2">
              {[...PUBLIC_NAV, ...QUICK_PAGES].map((item) => (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenu(false)}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-[#171717] hover:bg-[#F7F8FA] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-[#E8EAED] dark:border-slate-800">
              <Link
                to="/login"
                onClick={() => setMobileMenu(false)}
                className="flex w-full items-center justify-center rounded-lg border border-[#E8EAED] py-2 text-xs font-semibold dark:border-slate-700"
              >
                Portal Login (22 Roles & Patient Portal)
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Reference-Inspired 4-Column Footer */}
      <footer className="border-t border-[#E8EAED] bg-[#F8FAFC] dark:border-slate-800 dark:bg-[#080F1A]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB]">
                  <Cross className="h-4 w-4" />
                </div>
                <span className="text-base font-bold text-[#171717] dark:text-white">MICRO360</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#626A73] dark:text-slate-400">
                ONE HOSPITAL. EVERY DEPARTMENT. ONE SMART PLATFORM. Independent enterprise hospital
                operations and patient care platform.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-white">
                Patient Services
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-[#626A73] dark:text-slate-400">
                <li><Link to="/appointments/book" className="hover:text-[#2563EB]">Appointment Booking</Link></li>
                <li><Link to="/patient-portal" className="hover:text-[#2563EB]">Patient Portal</Link></li>
                <li><Link to="/health-packages" className="hover:text-[#2563EB]">Health Packages</Link></li>
                <li><Link to="/health-checkups" className="hover:text-[#2563EB]">Health Checkups</Link></li>
                <li><Link to="/insurance" className="hover:text-[#2563EB]">Insurance Information</Link></li>
                <li><Link to="/feedback" className="hover:text-[#2563EB]">Patient Feedback</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-white">
                Hospital & Clinical
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-[#626A73] dark:text-slate-400">
                <li><Link to="/about" className="hover:text-[#2563EB]">About Hospital</Link></li>
                <li><Link to="/leadership" className="hover:text-[#2563EB]">Hospital Leadership</Link></li>
                <li><Link to="/specialities" className="hover:text-[#2563EB]">Medical Specialities</Link></li>
                <li><Link to="/facilities" className="hover:text-[#2563EB]">Facilities & ICU</Link></li>
                <li><Link to="/blood-bank" className="hover:text-[#2563EB]">Blood Bank</Link></li>
                <li><Link to="/careers" className="hover:text-[#2563EB]">Careers</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-white">
                Emergency & Contact
              </h4>
              <ul className="mt-3 space-y-2 text-xs text-[#626A73] dark:text-slate-400">
                <li>100 Health Science Corridor, Medical District</li>
                <li>24/7 Helpline: +91 800-360-9111</li>
                <li>General Desk: +91 80-4000-3600</li>
                <li>Email: care@micro360-hospital.local</li>
                <li><Link to="/news" className="hover:text-[#2563EB]">News & Updates</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-[#E8EAED] pt-6 text-xs text-[#626A73] sm:flex-row dark:border-slate-800 dark:text-slate-400">
            <p>© {new Date().getFullYear()} MICRO360 – 360 Degree Hospital Management System. Development sample data only.</p>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
            >
              Back to top
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>

      <Modal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search MICRO360 Hospital"
        subtitle="Jump to any public hospital service, department, or portal."
      >
        <div className="space-y-3">
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search departments, blood bank, health packages, portal..."
            className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-sm focus:border-[#2563EB] focus:outline-none dark:border-slate-700 dark:bg-[#0B1320]"
            autoFocus
          />
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {filteredLinks.map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate(item.path);
                }}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium hover:bg-[#F7F8FA] dark:hover:bg-slate-800"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#2563EB]" />
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
