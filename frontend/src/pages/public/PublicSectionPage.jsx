import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, MessageSquarePlus, PhoneCall } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { Badge, Button, Card, Input } from '../../components/ui';
import { useToast } from '../../context/ToastContext';

const PAGE_COPY = {
  '/about': {
    eyebrow: 'About MICRO360',
    title: 'One Hospital. Every Department. One Smart Platform.',
    description:
      'MICRO360 is an integrated multi-speciality healthcare institution and digital ERP unifying clinical excellence, diagnostic precision, and transparent patient administration.',
    highlights: [
      'Centralized Electronic Medical Records across OPD, IPD, Emergency, and ICU.',
      'Multi-branch governance isolating hospital tenants and branch-level operations.',
      'ABDM interoperability readiness and auditable patient consent tracking.',
    ],
  },
  '/leadership': {
    eyebrow: 'Hospital Leadership',
    title: 'Clinical & Administrative Governance (Sample Profiles)',
    description: 'Guided by multidisciplinary medical directors and healthcare operations leaders.',
    highlights: [
      'Medical Director Desk: Upholding evidence-based clinical protocols and patient safety.',
      'Chief Nursing Officer: Standardizing bedside care plans and shift handover quality.',
      'Chief Healthcare CIO: Ensuring secure, audit-logged clinical operations.',
    ],
  },
  '/departments': {
    eyebrow: 'Clinical & Support Departments',
    title: 'Hospital Departments Directory',
    description: 'Live department catalog loaded from the MICRO360 PostgreSQL database.',
  },
  '/doctors': {
    eyebrow: 'Specialists',
    title: 'Medical Specialists & Consultants (Sample Profiles)',
    description: 'Consult with verified department specialists across OPD and IPD clinics.',
  },
  '/specialities': {
    eyebrow: 'Centres of Excellence',
    title: 'Medical Specialities',
    description: 'Cardiology, Neurology, Orthopedics, Emergency & Trauma, Oncology, Dialysis, Pediatrics, and General Medicine.',
    highlights: [
      '24/7 Primary Angioplasty & Stroke Response Team',
      'Comprehensive Joint Replacement & Trauma Reconstruction',
      'Neonatal & Pediatric Intensive Care Services',
    ],
  },
  '/facilities': {
    eyebrow: 'Infrastructure',
    title: 'Hospital Facilities & Technology',
    description: 'Modern inpatient wards, modular OTs, ICU suites, 128-Slice CT, 3T MRI, CSSD, and Central Pharmacy.',
    highlights: [
      'General, Semi-Private, Private, ICU, and Emergency Triage Beds',
      'PACS & DICOM-ready Diagnostic Imaging',
      'Automated Medical Gas, HVAC & Biomedical Maintenance Tracking',
    ],
  },
  '/services': {
    eyebrow: 'Healthcare Services',
    title: 'End-to-End Patient Services',
    description: 'From online OPD scheduling and emergency ambulance dispatch to cashless insurance and home follow-up.',
    highlights: [
      'Online & Walk-In OPD with Digital Queue Tokens',
      '24/7 Pathology Lab, Radiology & Batch-Safe Pharmacy',
      'Telemedicine, Physiotherapy & Preventive Health Checkups',
    ],
  },
  '/appointments/book': {
    eyebrow: 'Online Scheduling',
    title: 'Book an Outpatient Appointment',
    description: 'Select a department and specialist below to receive an instant digital token.',
  },
  '/patient-portal': {
    eyebrow: 'Self-Service Access',
    title: 'Patient & Authorized Family Portal',
    description: 'Sign in with your Patient or Authorized Attendant credentials to view appointments, prescriptions, lab reports, and billing.',
  },
  '/health-packages': {
    eyebrow: 'Preventive Screening',
    title: 'Preventive Health Packages (Sample)',
    description: 'Curated diagnostic checkup bundles for executive wellness, cardiac care, and senior citizens.',
  },
  '/insurance': {
    eyebrow: 'TPA & Cashless Care',
    title: 'Insurance & Cashless Hospitalization',
    description: 'Dedicated pre-authorization desk supporting corporate TPAs, reimbursement claims, and ABDM health ID linkage.',
    highlights: [
      'Pre-authorization submission & status tracking',
      'Itemized inpatient billing aligned with insurer guidelines',
      'Dedicated Insurance Manager approval desk',
    ],
  },
  '/emergency-services': {
    eyebrow: '24/7 Acute Care',
    title: 'Emergency, Trauma & Ambulance Services',
    description: 'Rapid triage classification, resuscitation bays, and ALS/BLS ambulance coordination.',
    highlights: [
      '24/7 Emergency Helpline: +91 800-360-9111',
      'Direct trauma escalation to ICU and Operation Theatres',
      'Real-time ambulance dispatch tracking',
    ],
  },
  '/blood-bank': {
    eyebrow: 'Transfusion Medicine',
    title: 'MICRO360 Blood Bank Services',
    description: 'Component-separated blood inventory (PRBC, Platelets, FFP) with donor screening and expiry safety.',
    highlights: [
      '24/7 emergency cross-matching support',
      'Strict bag expiry and quarantine controls',
      'Voluntary blood donation camp coordination',
    ],
  },
  '/health-checkups': {
    eyebrow: 'Annual Wellness',
    title: 'Master Health Checkups',
    description: 'Early detection screening panels integrated directly with Pathology LIS and Physician consultation.',
  },
  '/feedback': {
    eyebrow: 'Patient Experience',
    title: 'Patient Feedback & Testimonials',
    description: 'Share your clinical or service experience to help our Quality & Patient Experience team continuously improve.',
  },
  '/careers': {
    eyebrow: 'Join MICRO360',
    title: 'Careers in Healthcare & Clinical Operations',
    description: 'Opportunities for physicians, critical care nurses, lab technologists, pharmacists, and hospital administrators (Sample Listings).',
    highlights: [
      'Consultant Physicians & Intensivists',
      'ICU & OT Scrub Nurses',
      'Clinical Pharmacists & Lab Technologists',
    ],
  },
  '/news': {
    eyebrow: 'Announcements',
    title: 'Hospital News, Camps & Live Notices',
    description: 'Latest community health camps, emergency advisories, and hospital bulletins.',
  },
  '/contact': {
    eyebrow: 'Reach Us',
    title: 'Contact MICRO360 Multi-Speciality Hospital',
    description: '100 Health Science Corridor, Medical District • Emergency: +91 800-360-9111 • General: +91 80-4000-3600',
    highlights: [
      'Main Central Campus: 100 Health Science Corridor',
      'North Metro Branch: 42 North Outer Ring Road',
      'Email: care@micro360-hospital.local',
    ],
  },
};

export function PublicSectionPage({ routePath }) {
  const { addToast } = useToast();
  const [homeData, setHomeData] = useState(null);
  const [fbForm, setFbForm] = useState({ authorName: '', department: 'Cardiology', rating: 5, comment: '' });
  const [submittingFb, setSubmittingFb] = useState(false);

  const info = PAGE_COPY[routePath] || PAGE_COPY['/about'];

  useEffect(() => {
    erpService.getPublicHome().then(setHomeData).catch(() => {});
  }, []);

  const handleFeedbackSubmit = async (e) => {
    e.preventDefault();
    setSubmittingFb(true);
    try {
      await erpService.submitPublicFeedback(fbForm);
      addToast({ title: 'Feedback Submitted', message: 'Saved to PostgreSQL PatientFeedback ledger.', tone: 'success' });
      setFbForm({ authorName: '', department: 'Cardiology', rating: 5, comment: '' });
      const refreshed = await erpService.getPublicHome();
      setHomeData(refreshed);
    } catch (err) {
      addToast({ title: 'Submission Failed', message: err.message, tone: 'error' });
    } finally {
      setSubmittingFb(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-10">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8EAED] pb-8 dark:border-slate-800">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
            {info.eyebrow}
          </span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#171717] sm:text-4xl dark:text-white">
            {info.title}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[#626A73] dark:text-slate-300">
            {info.description}
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EAED] px-3.5 py-2 text-xs font-semibold hover:bg-[#F7F8FA] dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>
      </div>

      {info.highlights && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {info.highlights.map((h) => (
            <div key={h} className="flex items-start gap-3 rounded-2xl border border-[#E8EAED] bg-[#F7F8FA] p-5 dark:border-slate-800 dark:bg-[#0F1E33]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <p className="text-xs leading-relaxed text-[#171717] dark:text-slate-200">{h}</p>
            </div>
          ))}
        </div>
      )}

      {routePath === '/departments' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(homeData?.departments || []).map((d) => (
            <Card key={d.id} title={d.name} subtitle={`${d.category} • ${d.floor || 'Hospital Wing'}`}>
              <p className="text-xs text-[#626A73] dark:text-slate-300">{d.description}</p>
            </Card>
          ))}
        </div>
      )}

      {routePath === '/doctors' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(homeData?.doctors || []).map((doc) => (
            <Card key={doc.id} title={doc.name} subtitle={doc.department}>
              <p className="text-xs text-[#626A73] dark:text-slate-300">{doc.designation}</p>
              <p className="mt-1 text-[11px] text-[#8898AA]">{doc.qualification}</p>
              <Link to="/appointments/book" className="mt-3 inline-block text-xs font-semibold text-[#2563EB] hover:underline">
                Book Consultation →
              </Link>
            </Card>
          ))}
        </div>
      )}

      {(routePath === '/health-packages' || routePath === '/health-checkups') && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(homeData?.healthPackages || []).map((pkg) => (
            <Card key={pkg.id} title={pkg.name} subtitle={`${pkg.testsCount} Lab & Clinical Checks`}>
              <p className="text-xs text-[#626A73] dark:text-slate-300">{pkg.description}</p>
            </Card>
          ))}
        </div>
      )}

      {routePath === '/news' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(homeData?.notices || []).map((n) => (
            <Card key={n.id} title={n.title} action={<Badge tone="brand">{n.category}</Badge>}>
              <p className="text-xs text-[#626A73] dark:text-slate-300">{n.content}</p>
            </Card>
          ))}
        </div>
      )}

      {routePath === '/patient-portal' && (
        <Card title="Access Your Patient & Family Portal" subtitle="Protected by JWT authentication and patient consent records.">
          <p className="text-xs text-[#626A73] dark:text-slate-300">
            Patients and Authorized Patient Attendants can sign in using the Portal Login page to
            view appointments, lab reports, prescriptions, and billing statements.
          </p>
          <div className="mt-4 flex gap-3">
            <Link to="/login" className="inline-flex h-10 items-center rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
              Go to Portal Login →
            </Link>
            <Link to="/appointments/book" className="inline-flex h-10 items-center rounded-lg border border-[#E8EAED] px-4 text-xs font-semibold dark:border-slate-700">
              Book New Visit
            </Link>
          </div>
        </Card>
      )}

      {routePath === '/feedback' && (
        <Card title="Submit Patient Feedback" subtitle="Stored directly in PostgreSQL PatientFeedback table.">
          <form onSubmit={handleFeedbackSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              id="fb-name"
              label="Your Name"
              required
              value={fbForm.authorName}
              onChange={(e) => setFbForm({ ...fbForm, authorName: e.target.value })}
            />
            <Input
              id="fb-dept"
              label="Department Visited"
              required
              value={fbForm.department}
              onChange={(e) => setFbForm({ ...fbForm, department: e.target.value })}
            />
            <Input
              id="fb-rating"
              type="number"
              min="1"
              max="5"
              label="Rating (1-5)"
              required
              value={fbForm.rating}
              onChange={(e) => setFbForm({ ...fbForm, rating: e.target.value })}
            />
            <div className="sm:col-span-3">
              <Input
                id="fb-comment"
                label="Feedback Comment"
                required
                value={fbForm.comment}
                onChange={(e) => setFbForm({ ...fbForm, comment: e.target.value })}
                placeholder="Share your experience..."
              />
            </div>
            <div className="sm:col-span-3">
              <Button type="submit" loading={submittingFb} icon={MessageSquarePlus}>
                Submit Feedback
              </Button>
            </div>
          </form>
        </Card>
      )}

      {(routePath === '/appointments/book' || routePath === '/emergency-services') && (
        <div className="rounded-2xl border border-[#E8EAED] bg-[#183B56] p-6 text-white dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <PhoneCall className="h-6 w-6 text-sky-300" />
              <div>
                <h3 className="text-base font-bold">Need Immediate Clinical Assistance?</h3>
                <p className="text-xs text-slate-200">
                  Call +91 800-360-9111 or return to the Home booking section to reserve an instant token.
                </p>
              </div>
            </div>
            <Link to="/" className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]">
              Open Booking Form →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
