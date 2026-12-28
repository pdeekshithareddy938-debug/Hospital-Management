import { env } from '../config/env.js';
import { prisma } from '../config/database.js';

export function isBrevoConfigured() {
  return Boolean(env.brevo.apiKey && env.brevo.senderEmail);
}

const TEMPLATES = {
  PATIENT_WELCOME: {
    subject: 'Welcome to MICRO360 — Registration Confirmed',
    title: 'Welcome to MICRO360 Smart Hospital',
    body: (p) =>
      `Your patient account is active under Patient ID <strong>${escapeHtml(p.mrn || '')}</strong>. Sign in to the Patient Portal anytime to book appointments, track your queue token, and access reports.`,
  },
  APPOINTMENT_BOOKED: {
    subject: 'MICRO360 — Appointment Confirmation',
    title: 'Appointment Scheduled',
    body: (p) =>
      `Appointment <strong>${escapeHtml(p.appointmentNo || '')}</strong> (Token #${escapeHtml(String(p.tokenNumber || '-'))}) with ${escapeHtml(p.doctorName || 'your doctor')} is confirmed for ${escapeHtml(p.scheduledAt || '')}.`,
  },
  APPOINTMENT_UPDATED: {
    subject: 'MICRO360 — Appointment Status Update',
    title: 'Appointment Status Updated',
    body: (p) =>
      `Appointment <strong>${escapeHtml(p.appointmentNo || '')}</strong> status is now <strong>${escapeHtml(p.status || '')}</strong>.`,
  },
  APPOINTMENT_CANCELLED: {
    subject: 'MICRO360 — Appointment Cancelled',
    title: 'Appointment Cancelled',
    body: (p) =>
      `Your appointment <strong>${escapeHtml(p.appointmentNo || '')}</strong> has been cancelled as requested. You can book a new slot anytime via your Patient Portal.`,
  },
  PASSWORD_RESET: {
    subject: 'MICRO360 — Password Recovery Verification Code',
    title: 'Password Recovery Request',
    body: (p) =>
      `Use verification code <strong>${escapeHtml(p.code || '')}</strong> within 10 minutes to reset your MICRO360 portal password. If you did not request this, contact hospital IT governance.`,
  },
  PAYMENT_RECEIPT: {
    subject: 'MICRO360 — Payment Receipt Confirmed',
    title: 'Payment Receipt Issued',
    body: (p) =>
      `Receipt <strong>${escapeHtml(p.receiptNo || '')}</strong> for <strong>₹${escapeHtml(String(p.amount || '0'))}</strong> (${escapeHtml(p.method || 'RAZORPAY')}) on Invoice ${escapeHtml(p.invoiceNo || '')} has been verified.`,
  },
  LAB_RESULT_RELEASED: {
    subject: 'MICRO360 — Laboratory Report Available',
    title: 'Laboratory Report Published',
    body: (p) =>
      `Diagnostic order <strong>${escapeHtml(p.orderNo || '')}</strong> has been verified by Pathology and released to your Patient Portal.`,
  },
  PRESCRIPTION_ISSUED: {
    subject: 'MICRO360 — Digital E-Prescription Ready',
    title: 'New Prescription Issued',
    body: (p) =>
      `Prescription <strong>${escapeHtml(p.rxNumber || '')}</strong> has been transmitted to MICRO360 Pharmacy and is visible in your Patient Portal.`,
  },
  ADMISSION_CREATED: {
    subject: 'MICRO360 — Inpatient Admission Confirmed',
    title: 'Inpatient Admission Confirmation',
    body: (p) =>
      `Inpatient Admission <strong>${escapeHtml(p.admissionNo || '')}</strong> has been registered with bed allocation <strong>${escapeHtml(p.bedNumber || '')}</strong>.`,
  },
  DISCHARGE_SUMMARY: {
    subject: 'MICRO360 — Discharge Cleared',
    title: 'Hospital Discharge Completed',
    body: (p) =>
      `Admission <strong>${escapeHtml(p.admissionNo || '')}</strong> has completed medical and billing clearance. Your summary is available in your Patient Portal.`,
  },
};

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildMicro360EmailHtml(templateKey, params = {}) {
  const tpl = TEMPLATES[templateKey] || TEMPLATES.PATIENT_WELCOME;
  const portalUrl = `${env.frontendUrl}/portal/patient/login`;
  return {
    subject: tpl.subject,
    htmlContent: `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#EFF6FF;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #DBEAFE;">
      <tr>
        <td style="padding:20px 28px;background:linear-gradient(135deg,#0066FF,#1D4ED8);color:#FFFFFF;">
          <div style="font-size:18px;font-weight:700;letter-spacing:-0.01em;">+ MICRO360 Smart Hospital</div>
          <div style="font-size:12px;opacity:0.88;margin-top:2px;">360° Connected Healthcare Ecosystem</div>
        </td>
      </tr>
      <tr>
        <td style="padding:26px 28px;">
          <h2 style="margin:0 0 12px 0;font-size:20px;color:#0F172A;">${escapeHtml(tpl.title)}</h2>
          <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#334155;">${tpl.body(params)}</p>
          <a href="${escapeHtml(portalUrl)}" style="display:inline-block;padding:11px 22px;background:#0066FF;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;border-radius:10px;">Open MICRO360 Portal</a>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 28px;background:#F8FAFC;font-size:11px;color:#64748B;border-top:1px solid #E2E8F0;">
          For privacy, clinical specifics are visible only after authenticated login.
        </td>
      </tr>
    </table>
  </body>
</html>`,
  };
}

export async function sendTransactionalEmail({
  userId = null,
  toEmail,
  toName = 'MICRO360 User',
  templateKey,
  params = {},
  resourceType = null,
  resourceId = null,
}) {
  if (!toEmail || !String(toEmail).includes('@')) {
    return { status: 'SKIPPED_INVALID_RECIPIENT' };
  }
  const { subject, htmlContent } = buildMicro360EmailHtml(templateKey, params);

  if (!isBrevoConfigured()) {
    await logEmailSafe({
      userId,
      recipientEmail: toEmail,
      templateKey,
      subject,
      resourceType,
      resourceId,
      status: 'SKIPPED_NO_CONFIG',
      errorMessage: 'BREVO_API_KEY or BREVO_SENDER_EMAIL is not configured.',
    });
    return { status: 'SKIPPED_NO_CONFIG' };
  }

  try {
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': env.brevo.apiKey,
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: env.brevo.senderName, email: env.brevo.senderEmail },
        to: [{ email: toEmail, name: toName }],
        subject,
        htmlContent,
      }),
    });

    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      await logEmailSafe({
        userId,
        recipientEmail: toEmail,
        templateKey,
        subject,
        resourceType,
        resourceId,
        status: 'FAILED',
        errorMessage: json?.message || `HTTP ${resp.status}`,
      });
      return { status: 'FAILED', error: json?.message || `HTTP ${resp.status}` };
    }

    await logEmailSafe({
      userId,
      recipientEmail: toEmail,
      templateKey,
      subject,
      resourceType,
      resourceId,
      providerMessageId: json?.messageId || null,
      status: 'SENT',
    });
    return { status: 'SENT', messageId: json?.messageId || null };
  } catch (err) {
    await logEmailSafe({
      userId,
      recipientEmail: toEmail,
      templateKey,
      subject,
      resourceType,
      resourceId,
      status: 'FAILED',
      errorMessage: err?.message || 'Network failure calling Brevo',
    });
    return { status: 'FAILED', error: err?.message };
  }
}

async function logEmailSafe(data) {
  try {
    await prisma.emailNotificationLog.create({ data });
  } catch {
    // Non-blocking audit fail-safe
  }
}
