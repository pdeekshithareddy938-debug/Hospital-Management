import axios, { AxiosRequestConfig } from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5055/api/v2';

export function getToken(): string | null {
  return localStorage.getItem('micro360_v2_token');
}

const httpClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

httpClient.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function apiCall<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    const config: AxiosRequestConfig = {
      url: path,
      method: (options.method || 'GET') as AxiosRequestConfig['method'],
      data: options.body ? JSON.parse(String(options.body)) : undefined,
      headers: (options.headers as Record<string, string>) || undefined,
    };
    const res = await httpClient.request(config);
    return res.data?.data as T;
  } catch (err: any) {
    const serverMsg = err?.response?.data?.message;
    const status = err?.response?.status;
    throw new Error(serverMsg || (status ? `HTTP ${status}` : err?.message || 'Network error'));
  }
}

export const smartApi = {
  getPublicOverview: () => apiCall('/public/overview'),
  getIntegrationStatus: () => apiCall('/integrations/status'),
  login: (payload: { identifier: string; password: string; portalKey?: string }) =>
    apiCall<{ accessToken: string; refreshToken: string; user: any }>('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  googleSignIn: (payload: { idToken: string; portalKey?: string }) =>
    apiCall<{ accessToken: string; refreshToken: string; user: any }>('/auth/google', { method: 'POST', body: JSON.stringify(payload) }),
  registerPatient: (payload: Record<string, any>) =>
    apiCall('/auth/register-patient', { method: 'POST', body: JSON.stringify(payload) }),
  forgotPassword: (payload: { identifier: string; portalKey?: string }) =>
    apiCall<{ maskedEmail: string; expiresInMinutes: number; devResetCode?: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
  resetPassword: (payload: { identifier: string; code: string; newPassword: string; portalKey?: string }) =>
    apiCall('/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => apiCall('/auth/me'),
  updateProfile: (payload: Record<string, any>) => apiCall('/auth/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  logout: (refreshToken?: string | null) => apiCall('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken }) }).catch(() => null),
  getNotifications: () => apiCall('/notifications'),
  markNotificationRead: (id: string) => apiCall(`/notifications/${id}/read`, { method: 'PATCH' }),
  getDashboard: (portalKey: string) => apiCall(`/portals/${portalKey}/dashboard`),

  listPatients: (q = '') => apiCall(`/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createPatient: (payload: any) => apiCall('/patients', { method: 'POST', body: JSON.stringify(payload) }),
  getPatientChart: (id: string) => apiCall(`/patients/${id}`),
  listDoctors: (params?: { date?: string; q?: string; departmentId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.q) qs.set('q', params.q);
    if (params?.departmentId) qs.set('departmentId', params.departmentId);
    return apiCall(`/doctors${qs.toString() ? `?${qs.toString()}` : ''}`);
  },
  listAppointments: () => apiCall('/appointments'),
  createAppointment: (payload: any) => apiCall('/appointments', { method: 'POST', body: JSON.stringify(payload) }),
  updateAppointment: (id: string, payload: any) => apiCall(`/appointments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  saveConsultation: (payload: any) => apiCall('/clinical/consultations', { method: 'POST', body: JSON.stringify(payload) }),
  saveNursingEntry: (payload: any) => apiCall('/clinical/nursing', { method: 'POST', body: JSON.stringify(payload) }),
  listWardsBeds: () => apiCall('/wards-beds'),
  updateBedStatus: (id: string, status: string) => apiCall(`/beds/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  listAdmissions: () => apiCall('/admissions'),
  createAdmission: (payload: any) => apiCall('/admissions', { method: 'POST', body: JSON.stringify(payload) }),
  transferBed: (id: string, payload: any) => apiCall(`/admissions/${id}/transfer`, { method: 'POST', body: JSON.stringify(payload) }),
  dischargeAdmission: (id: string, payload: any) => apiCall(`/admissions/${id}/discharge`, { method: 'POST', body: JSON.stringify(payload) }),
  listEmergencies: () => apiCall('/emergencies'),
  createEmergency: (payload: any) => apiCall('/emergencies', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmergency: (id: string, payload: any) => apiCall(`/emergencies/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listLabCatalog: () => apiCall('/lab/catalog'),
  listLabOrders: () => apiCall('/lab/orders'),
  createLabOrder: (payload: any) => apiCall('/lab/orders', { method: 'POST', body: JSON.stringify(payload) }),
  progressLabOrder: (id: string, payload: any) => apiCall(`/lab/orders/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listRadOrders: () => apiCall('/radiology/orders'),
  createRadOrder: (payload: any) => apiCall('/radiology/orders', { method: 'POST', body: JSON.stringify(payload) }),
  progressRadOrder: (id: string, payload: any) => apiCall(`/radiology/orders/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listPharmacy: () => apiCall('/pharmacy'),
  createMedicine: (payload: any) => apiCall('/pharmacy/medicines', { method: 'POST', body: JSON.stringify(payload) }),
  dispenseMedicine: (payload: any) => apiCall('/pharmacy/dispense', { method: 'POST', body: JSON.stringify(payload) }),

  listInvoices: () => apiCall('/billing/invoices'),
  createInvoice: (payload: any) => apiCall('/billing/invoices', { method: 'POST', body: JSON.stringify(payload) }),
  recordPayment: (payload: any) => apiCall('/billing/payments', { method: 'POST', body: JSON.stringify(payload) }),
  createRazorpayOrder: (payload: { invoiceId: string; amount?: number }) =>
    apiCall('/billing/razorpay/order', { method: 'POST', body: JSON.stringify(payload) }),
  verifyRazorpayPayment: (payload: {
    invoiceId: string;
    amountInr?: number;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) => apiCall('/billing/razorpay/verify', { method: 'POST', body: JSON.stringify(payload) }),
  createRefund: (payload: any) => apiCall('/billing/refunds', { method: 'POST', body: JSON.stringify(payload) }),

  listInsurance: () => apiCall('/insurance'),
  createClaim: (payload: any) => apiCall('/insurance/claims', { method: 'POST', body: JSON.stringify(payload) }),
  updateClaim: (id: string, payload: any) => apiCall(`/insurance/claims/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listOt: () => apiCall('/ot'),
  scheduleSurgery: (payload: any) => apiCall('/ot/surgeries', { method: 'POST', body: JSON.stringify(payload) }),
  updateSurgery: (id: string, payload: any) => apiCall(`/ot/surgeries/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listInventory: () => apiCall('/inventory'),
  createInventoryItem: (payload: any) => apiCall('/inventory/items', { method: 'POST', body: JSON.stringify(payload) }),
  poAction: (payload: any) => apiCall('/inventory/purchase-orders', { method: 'POST', body: JSON.stringify(payload) }),

  listGovernance: () => apiCall('/governance'),
  createDepartment: (payload: any) => apiCall('/governance/departments', { method: 'POST', body: JSON.stringify(payload) }),
  createStaffUser: (payload: any) => apiCall('/governance/users', { method: 'POST', body: JSON.stringify(payload) }),
  listHr: () => apiCall('/hr'),
  createHrEntry: (payload: any) => apiCall('/hr/entries', { method: 'POST', body: JSON.stringify(payload) }),
  submitFeedback: (payload: any) => apiCall('/feedback', { method: 'POST', body: JSON.stringify(payload) }),
};
