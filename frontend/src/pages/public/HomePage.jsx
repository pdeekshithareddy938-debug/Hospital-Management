import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BedDouble,
  CalendarCheck,
  CheckCircle2,
  Droplets,
  HeartPulse,
  MessageSquareHeart,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { Badge, Button, Card, Input } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { formatCurrency } from '../../utilities/formatters';

export function HomePage() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('PACKAGES');
  const [bookingResult, setBookingResult] = useState(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    departmentId: '',
    doctorId: '',
    scheduledAt: '',
    reason: '',
  });

  useEffect(() => {
    erpService
      .getPublicHome()
      .then((res) => {
        setData(res);
        if (res.departments?.length > 0 && res.doctors?.length > 0) {
          setBookingForm((prev) => ({
            ...prev,
            departmentId: res.doctors[0].departmentId || res.departments[0].id,
            doctorId: res.doctors[0].id,
          }));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleBookAppointment = async (e) => {
    e.preventDefault();
    setSubmittingBooking(true);
    try {
      const res = await erpService.bookPublicAppointment(bookingForm);
      setBookingResult(res.data);
      addToast({
        title: 'Appointment Confirmed',
        message: `Token #${res.data.tokenNumber} issued (${res.data.appointmentNo})`,
        tone: 'success',
      });
    } catch (error) {
      addToast({ title: 'Booking Failed', message: error.message, tone: 'error' });
    } finally {
      setSubmittingBooking(false);
    }
  };

  return (
    <div>
      {/* 1. Hero Section (12-column reference-inspired layout) */}
      <section className="border-b border-[#E8EAED] bg-white py-14 sm:py-20 dark:border-slate-800 dark:bg-[#0B1320]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0F766E]/20 bg-[#0F766E]/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-300">
              ONE HOSPITAL. EVERY DEPARTMENT. ONE SMART PLATFORM.
            </span>
            <h1 className="mt-4 text-4xl font-bold tracking-tight leading-[1.12] text-[#171717] sm:text-5xl lg:text-6xl dark:text-white">
              Connected Clinical Care, Diagnostics & Hospital ERP.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#626A73] sm:text-lg dark:text-slate-300">
              MICRO360 unites patient intake, OPD/IPD care, ICU & Operation Theatres, Pathology,
              Radiology, Batch-Safe Pharmacy, Insurance Billing, and Multi-Branch Operations on one
              secure PostgreSQL platform.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/appointments/book"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#2563EB] px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                Book Appointment
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/departments"
                className="inline-flex h-11 items-center rounded-lg border border-[#E8EAED] bg-white px-5 text-sm font-semibold text-[#171717] hover:bg-[#F7F8FA] dark:border-slate-700 dark:bg-[#0F1E33] dark:text-white dark:hover:bg-slate-800"
              >
                Explore Departments
              </Link>
              <Link
                to="/login"
                className="inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold text-[#2563EB] hover:underline"
              >
                Staff & Patient Portal →
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-6 text-xs font-medium text-[#172B3A] dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                22 Role-Based Portals
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                ABDM Interoperability Ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                24/7 Emergency & Blood Bank
              </span>
            </div>
          </div>

          {/* Right Clinical Highlight Card */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl border border-[#E8EAED] bg-[#F7F8FA] p-6 shadow-card dark:border-slate-800 dark:bg-[#0F1E33]">
              <div className="flex items-center justify-between">
                <Badge tone="teal">Live Development DB Preview</Badge>
                <span className="text-xs font-mono text-[#626A73] dark:text-slate-400">
                  M360-CENTRAL
                </span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-[#171717] dark:text-white">
                {data?.hospital?.name || 'MICRO360 Multi-Speciality Hospital'}
              </h2>
              <p className="mt-1 text-xs text-[#626A73] dark:text-slate-400">
                Sample hospital operational telemetry & emergency desk overview.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#E8EAED] bg-white p-3.5 dark:border-slate-700 dark:bg-[#0B1320]">
                  <p className="text-[11px] text-[#626A73] dark:text-slate-400">Available Beds</p>
                  <p className="mt-1 text-2xl font-bold text-[#171717] dark:text-white tabular-nums">
                    {loading ? '—' : data?.liveStats?.availableBeds ?? 0}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E8EAED] bg-white p-3.5 dark:border-slate-700 dark:bg-[#0B1320]">
                  <p className="text-[11px] text-[#626A73] dark:text-slate-400">Clinical Depts</p>
                  <p className="mt-1 text-2xl font-bold text-[#171717] dark:text-white tabular-nums">
                    {loading ? '—' : data?.liveStats?.activeDepartments ?? 0}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs dark:border-rose-900/50 dark:bg-rose-950/40">
                <div className="flex items-center gap-2 font-semibold text-rose-700 dark:text-rose-300">
                  <PhoneCall className="h-4 w-4" />
                  <span>24/7 Emergency Helpline</span>
                </div>
                <span className="font-bold text-rose-800 dark:text-rose-200">
                  {data?.hospital?.emergencyPhone || '+91 800-360-9111'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Dark Navy Live Notice Ribbon (Reference #183B56 band) */}
      <section className="bg-[#183B56] px-4 py-3.5 text-white dark:bg-[#0F1E33]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="rounded-md bg-[#2563EB] px-2.5 py-1 font-semibold">Live Bulletin</span>
            <p className="text-slate-100">
              {data?.notices?.[0]?.title || '24/7 Emergency & Cardiac Triage Operational (Sample Notice)'}
            </p>
          </div>
          <Link to="/news" className="font-semibold text-sky-300 hover:underline">
            View All Notices & Updates →
          </Link>
        </div>
      </section>

      {/* 3. Hospital Statistics Strip */}
      <section className="border-b border-[#E8EAED] bg-[#F7F8FA] py-10 dark:border-slate-800 dark:bg-[#0F1E33]/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="mb-4 text-center text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
            Live Development Database Metrics (Synthetic Sample Records Only)
          </p>
          <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
            {[
              { label: 'Hospital Branches', value: data?.liveStats?.branchesCount ?? 2 },
              { label: 'Active Departments', value: data?.liveStats?.activeDepartments ?? 10 },
              { label: 'Available Beds (Live DB)', value: data?.liveStats?.availableBeds ?? 13 },
              { label: 'Sample Registered Patients', value: data?.liveStats?.registeredPatients ?? 1 },
            ].map((stat, idx) => (
              <div
                key={stat.label}
                className={`text-center ${idx < 3 ? 'md:border-r md:border-[#E8EAED] dark:md:border-slate-800' : ''}`}
              >
                <p className="text-3xl font-bold text-[#171717] dark:text-white tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs font-medium text-[#626A73] dark:text-slate-400">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Medical Departments */}
      <section className="border-b border-[#E8EAED] py-16 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                Medical Specialities
              </p>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#171717] dark:text-white">
                Comprehensive Clinical Departments
              </h2>
            </div>
            <Link to="/departments" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Explore All Departments →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {(data?.departments || []).slice(0, 6).map((dept) => (
              <div
                key={dept.id}
                className="group rounded-2xl border border-[#E8EAED] bg-white p-5 shadow-card transition-all duration-150 hover:-translate-y-0.5 hover:shadow-elevated dark:border-slate-800 dark:bg-[#0F1E33]"
              >
                <div className="flex items-center justify-between">
                  <Badge tone="brand">{dept.category}</Badge>
                  <span className="text-xs font-mono text-[#626A73] dark:text-slate-400">
                    {dept.floor || 'Main Block'}
                  </span>
                </div>
                <h3 className="mt-3 text-lg font-bold text-[#171717] dark:text-white">
                  {dept.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#626A73] dark:text-slate-300">
                  {dept.description}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-[#E8EAED] pt-3 text-xs dark:border-slate-800">
                  <Link to="/appointments/book" className="font-semibold text-[#2563EB] hover:underline">
                    Book Consultation →
                  </Link>
                  <span className="text-[11px] text-[#0F766E] dark:text-emerald-400">{dept.code}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Featured Doctors & Hospital Leadership */}
      <section className="border-b border-[#E8EAED] bg-[#F7F8FA] py-16 dark:border-slate-800 dark:bg-[#0F1E33]/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                Sample Specialist Directory
              </p>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#171717] dark:text-white">
                Featured Medical Specialists
              </h2>
            </div>
            <Link to="/doctors" className="text-xs font-semibold text-[#2563EB] hover:underline">
              View All Doctors →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {(data?.doctors || []).map((doc) => (
              <div
                key={doc.id}
                className="rounded-2xl border border-[#E8EAED] bg-white p-5 shadow-card dark:border-slate-800 dark:bg-[#0F1E33]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-[#2563EB] dark:bg-blue-950/60">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#171717] dark:text-white">{doc.name}</h3>
                    <p className="text-xs text-[#0F766E] dark:text-emerald-400">{doc.department}</p>
                  </div>
                </div>
                <p className="mt-3 text-xs text-[#626A73] dark:text-slate-300">{doc.designation}</p>
                <p className="mt-1 text-[11px] text-[#8898AA]">{doc.qualification}</p>
                <div className="mt-4 flex items-center justify-between border-t border-[#E8EAED] pt-3 text-xs dark:border-slate-800">
                  <span className="font-semibold text-[#171717] dark:text-white">
                    OPD Fee: {formatCurrency(doc.consultationFee)}
                  </span>
                  <Link to="/appointments/book" className="font-semibold text-[#2563EB] hover:underline">
                    Schedule →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Health Packages & Facilities Tabs */}
      <section className="border-b border-[#E8EAED] py-16 dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                Preventive Care & Infrastructure
              </p>
              <h2 className="mt-1 text-3xl font-bold tracking-tight text-[#171717] dark:text-white">
                Health Packages & Hospital Facilities
              </h2>
            </div>
            <div className="inline-flex rounded-lg border border-[#E8EAED] bg-[#F7F8FA] p-1 dark:border-slate-700 dark:bg-[#0F1E33]">
              <button
                type="button"
                onClick={() => setActiveTab('PACKAGES')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'PACKAGES'
                    ? 'bg-white text-[#2563EB] shadow-subtle dark:bg-[#0B1320]'
                    : 'text-[#626A73] dark:text-slate-300'
                }`}
              >
                Health Packages
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('FACILITIES')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                  activeTab === 'FACILITIES'
                    ? 'bg-white text-[#2563EB] shadow-subtle dark:bg-[#0B1320]'
                    : 'text-[#626A73] dark:text-slate-300'
                }`}
              >
                Hospital Facilities
              </button>
            </div>
          </div>

          {activeTab === 'PACKAGES' ? (
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {(data?.healthPackages || []).map((pkg) => (
                <Card
                  key={pkg.id}
                  title={pkg.name}
                  subtitle={`${pkg.category} • ${pkg.testsCount} Parameters`}
                  action={<Badge tone="teal">{formatCurrency(pkg.price)}</Badge>}
                >
                  <p className="text-xs leading-relaxed text-[#626A73] dark:text-slate-300">
                    {pkg.description}
                  </p>
                  <Link
                    to="/appointments/book"
                    className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    Book Health Checkup →
                  </Link>
                </Card>
              ))}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                { icon: BedDouble, title: 'Modular ICU & Isolation Suites', desc: 'Dedicated critical care beds with centralized nursing observation logs.' },
                { icon: Activity, title: 'Operation Theatres & CSSD', desc: 'HEPA-filtered surgical suites with WHO safety checklists and CSSD tracking.' },
                { icon: Droplets, title: '24/7 Blood Bank & Transfusion', desc: 'Component separation, cross-matching, and real-time bag expiry tracking.' },
                { icon: HeartPulse, title: '128-Slice CT & 3T MRI', desc: 'DICOM & PACS-ready radiology workflows with rapid radiologist reporting.' },
                { icon: ShieldCheck, title: 'Cashless Insurance & TPA Desk', desc: 'Pre-authorization, claims lifecycle, and itemized billing transparency.' },
                { icon: UserCheck, title: 'Patient & Authorized Family Portal', desc: 'Access appointments, lab summaries, prescriptions, and online payments.' },
              ].map((fac) => {
                const Icon = fac.icon;
                return (
                  <Card key={fac.title} title={fac.title}>
                    <div className="flex items-start gap-3">
                      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#2563EB]" />
                      <p className="text-xs leading-relaxed text-[#626A73] dark:text-slate-300">{fac.desc}</p>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 7. Online Appointment Booking & Patient Testimonials */}
      <section className="bg-[#F7F8FA] py-16 dark:bg-[#0F1E33]/50">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12">
          {/* Online Booking Form (Connected to PostgreSQL) */}
          <div className="lg:col-span-7">
            <Card
              title="Book an Online OPD Appointment"
              subtitle="Creates a live patient encounter and digital queue token in PostgreSQL."
            >
              {bookingResult ? (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs dark:border-emerald-900 dark:bg-emerald-950/40">
                  <p className="font-bold text-emerald-800 dark:text-emerald-300">
                    Appointment Confirmed — Digital Token #{bookingResult.tokenNumber}
                  </p>
                  <p>Appointment No: <span className="font-mono font-semibold">{bookingResult.appointmentNo}</span></p>
                  <p>Patient MRN: <span className="font-mono font-semibold">{bookingResult.mrn}</span></p>
                  <p>Consultant: {bookingResult.doctor} ({bookingResult.department})</p>
                  <Button size="sm" variant="outline" onClick={() => setBookingResult(null)}>
                    Book Another Appointment
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleBookAppointment} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    id="bk-fn"
                    label="First Name"
                    required
                    value={bookingForm.firstName}
                    onChange={(e) => setBookingForm({ ...bookingForm, firstName: e.target.value })}
                    placeholder="First name"
                  />
                  <Input
                    id="bk-ln"
                    label="Last Name"
                    required
                    value={bookingForm.lastName}
                    onChange={(e) => setBookingForm({ ...bookingForm, lastName: e.target.value })}
                    placeholder="Last name"
                  />
                  <Input
                    id="bk-phone"
                    label="Phone Number"
                    required
                    value={bookingForm.phone}
                    onChange={(e) => setBookingForm({ ...bookingForm, phone: e.target.value })}
                    placeholder="+91 98765 00000"
                  />
                  <Input
                    id="bk-date"
                    type="datetime-local"
                    label="Preferred Date & Time"
                    required
                    value={bookingForm.scheduledAt}
                    onChange={(e) => setBookingForm({ ...bookingForm, scheduledAt: e.target.value })}
                  />
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium">Department</label>
                    <select
                      className="h-10 w-full rounded-lg border border-[#E8EAED] bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                      value={bookingForm.departmentId}
                      onChange={(e) => setBookingForm({ ...bookingForm, departmentId: e.target.value })}
                    >
                      {(data?.departments || []).map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium">Specialist Doctor</label>
                    <select
                      className="h-10 w-full rounded-lg border border-[#E8EAED] bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                      value={bookingForm.doctorId}
                      onChange={(e) => setBookingForm({ ...bookingForm, doctorId: e.target.value })}
                    >
                      {(data?.doctors || []).map((doc) => (
                        <option key={doc.id} value={doc.id}>{doc.name} ({doc.department})</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      id="bk-reason"
                      label="Chief Complaint / Reason for Visit"
                      value={bookingForm.reason}
                      onChange={(e) => setBookingForm({ ...bookingForm, reason: e.target.value })}
                      placeholder="Routine consultation, follow-up, preventive screening..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" loading={submittingBooking} icon={CalendarCheck} className="w-full">
                      Confirm Online Appointment
                    </Button>
                  </div>
                </form>
              )}
            </Card>
          </div>

          {/* Patient Testimonials */}
          <div className="space-y-4 lg:col-span-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                Sample Patient Feedback
              </p>
              <h3 className="mt-1 text-2xl font-bold text-[#171717] dark:text-white">
                Patient Experience Highlights
              </h3>
            </div>
            {(data?.feedbacks || []).map((fb) => (
              <div
                key={fb.id}
                className="rounded-2xl border border-[#E8EAED] bg-white p-4 shadow-card dark:border-slate-800 dark:bg-[#0F1E33]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#171717] dark:text-white">{fb.authorName}</span>
                  <Badge tone="brand">{fb.department} • {fb.rating}/5</Badge>
                </div>
                <p className="mt-2 text-xs text-[#626A73] dark:text-slate-300">{fb.comment}</p>
              </div>
            ))}
            <Link
              to="/feedback"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline"
            >
              <MessageSquareHeart className="h-4 w-4" />
              Submit Patient Feedback →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
