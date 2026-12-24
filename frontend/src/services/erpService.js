import { apiRequest } from './apiClient';

export const erpService = {
  getPublicHome: () => apiRequest('/public/home').then((r) => r.data),
  bookPublicAppointment: (data) =>
    apiRequest('/public/appointments', { method: 'POST', body: JSON.stringify(data) }),
  submitPublicFeedback: (data) =>
    apiRequest('/public/feedback', { method: 'POST', body: JSON.stringify(data) }),

  login: (creds) => apiRequest('/auth/login', { method: 'POST', body: JSON.stringify(creds) }).then((r) => r.data),
  registerPatient: (data) =>
    apiRequest('/auth/register-patient', { method: 'POST', body: JSON.stringify(data) }),
  forgotPassword: (identifier) =>
    apiRequest('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ identifier }) }),
  resetPassword: (data) =>
    apiRequest('/auth/reset-password', { method: 'POST', body: JSON.stringify(data) }),
  changePassword: (data) =>
    apiRequest('/auth/change-password', { method: 'POST', body: JSON.stringify(data) }),
  getMyActivity: () => apiRequest('/auth/activity').then((r) => r.data.logs),
  me: () => apiRequest('/auth/me').then((r) => r.data),
  logout: () => apiRequest('/auth/logout', { method: 'POST' }).catch(() => null),
  health: () => apiRequest('/health'),

  getPortalSummary: (portalId) => apiRequest(`/portals/${portalId}/summary`).then((r) => r.data),
  getRoleDashboard: (portalKey) => apiRequest(`/portals/role-dashboard/${portalKey}`).then((r) => r.data),
  getCommandCenter: () => apiRequest('/command-center/overview').then((r) => r.data),
  getAiInsights: () => apiRequest('/ai-intelligence/insights').then((r) => r.data),

  listNotifications: () => apiRequest('/notifications').then((r) => r.data.notifications),
  markNotificationRead: (id) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),

  listPatients: (q = '') => apiRequest(`/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.data.patients),
  createPatient: (data) => apiRequest('/patients', { method: 'POST', body: JSON.stringify(data) }),
  updatePatient: (id, data) => apiRequest(`/patients/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getPatient: (id) => apiRequest(`/patients/${id}`).then((r) => r.data.patient),

  listAppointments: () => apiRequest('/appointments').then((r) => r.data.appointments),
  createAppointment: (data) => apiRequest('/appointments', { method: 'POST', body: JSON.stringify(data) }),
  updateAppointmentStatus: (id, status) =>
    apiRequest(`/appointments/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  listOpdVisits: () => apiRequest('/opd').then((r) => r.data.visits),
  createOpdVisit: (data) => apiRequest('/opd', { method: 'POST', body: JSON.stringify(data) }),

  listBedsAndWards: () => apiRequest('/beds').then((r) => r.data.wards),
  updateBedStatus: (id, status) => apiRequest(`/beds/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),

  listAdmissions: () => apiRequest('/admissions').then((r) => r.data.admissions),
  createAdmission: (data) => apiRequest('/admissions', { method: 'POST', body: JSON.stringify(data) }),
  transferAdmissionBed: (id, data) => apiRequest(`/admissions/${id}/transfer`, { method: 'POST', body: JSON.stringify(data) }),
  dischargeAdmission: (id, payload) =>
    apiRequest(`/admissions/${id}/discharge`, { method: 'POST', body: JSON.stringify(payload) }),

  listEmergencyCases: () => apiRequest('/emergency').then((r) => r.data.cases),
  createEmergencyCase: (data) => apiRequest('/emergency', { method: 'POST', body: JSON.stringify(data) }),

  listLabOrders: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/lab-orders${query ? `?${query}` : ''}`).then((r) => r.data);
  },
  createLabOrder: (data) => apiRequest('/lab-orders', { method: 'POST', body: JSON.stringify(data) }),
  updateLabOrder: (id, data) => apiRequest(`/lab-orders/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getLabDashboard: () => apiRequest('/diagnostics/lab/dashboard').then((r) => r.data),
  listLabCatalog: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/diagnostics/lab/catalog${query ? `?${query}` : ''}`).then((r) => r.data.catalog);
  },
  upsertLabCatalogItem: (data) => apiRequest('/diagnostics/lab/catalog', { method: 'POST', body: JSON.stringify(data) }),
  updateLabCatalogItem: (id, data) => apiRequest(`/diagnostics/lab/catalog/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  handleLabSample: (id, data) => apiRequest(`/diagnostics/lab/orders/${id}/sample`, { method: 'POST', body: JSON.stringify(data) }),
  enterLabResults: (id, data) => apiRequest(`/diagnostics/lab/orders/${id}/results`, { method: 'POST', body: JSON.stringify(data) }),
  validateOrReleaseLabReport: (id, data) => apiRequest(`/diagnostics/lab/orders/${id}/validate`, { method: 'PATCH', body: JSON.stringify(data) }),
  acknowledgeCriticalLabAlert: (id) => apiRequest(`/diagnostics/lab/orders/${id}/acknowledge-critical`, { method: 'PATCH' }),

  listRadiologyOrders: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/radiology-orders${query ? `?${query}` : ''}`).then((r) => r.data.orders);
  },
  createRadiologyOrder: (data) => apiRequest('/radiology-orders', { method: 'POST', body: JSON.stringify(data) }),
  updateRadiologyOrder: (id, data) => apiRequest(`/radiology-orders/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getRadiologyDashboard: () => apiRequest('/diagnostics/radiology/dashboard').then((r) => r.data),
  listImagingCatalog: () => apiRequest('/diagnostics/radiology/catalog').then((r) => r.data.catalog),
  upsertImagingCatalogItem: (data) => apiRequest('/diagnostics/radiology/catalog', { method: 'POST', body: JSON.stringify(data) }),
  scheduleRadiologyStudy: (id, data) => apiRequest(`/diagnostics/radiology/orders/${id}/schedule`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateRadiologyWorkflow: (id, data) => apiRequest(`/diagnostics/radiology/orders/${id}/workflow`, { method: 'PATCH', body: JSON.stringify(data) }),
  getDiagnosticsReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/diagnostics/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  // Phase 11 Complete Pharmacy Management APIs
  getPharmacyDashboard: () => apiRequest('/pharmacy/dashboard').then((r) => r.data),
  getPharmacyAlerts: () => apiRequest('/pharmacy/alerts').then((r) => r.data),
  updatePharmacyAlertsConfig: (data) => apiRequest('/pharmacy/alerts-config', { method: 'PUT', body: JSON.stringify(data) }),
  listMedicineCategories: () => apiRequest('/pharmacy/categories').then((r) => r.data.categories),
  createMedicineCategory: (data) => apiRequest('/pharmacy/categories', { method: 'POST', body: JSON.stringify(data) }),
  updateMedicineCategory: (id, data) => apiRequest(`/pharmacy/categories/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listPharmacyMedicines: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/pharmacy/medicines${query ? `?${query}` : ''}`).then((r) => r.data.medicines);
  },
  addMedicine: (data) => apiRequest('/pharmacy/medicines', { method: 'POST', body: JSON.stringify(data) }),
  updateMedicine: (id, data) => apiRequest(`/pharmacy/medicines/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getMedicineHistory: (id) => apiRequest(`/pharmacy/medicines/${id}/history`).then((r) => r.data),
  listPharmacyBatches: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/pharmacy/batches${query ? `?${query}` : ''}`).then((r) => r.data.batches);
  },
  createPharmacyBatch: (data) => apiRequest('/pharmacy/batches', { method: 'POST', body: JSON.stringify(data) }),
  updatePharmacyBatch: (id, data) => apiRequest(`/pharmacy/batches/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listPharmacyPrescriptions: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/pharmacy/prescriptions${query ? `?${query}` : ''}`).then((r) => r.data.prescriptions);
  },
  updatePharmacyRxStatus: (id, data) => apiRequest(`/pharmacy/prescriptions/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  dispenseMedicine: (data) => apiRequest('/pharmacy/dispense', { method: 'POST', body: JSON.stringify(data) }),
  listPharmacyStockAdjustments: () => apiRequest('/pharmacy/stock/adjustments').then((r) => r.data.adjustments),
  adjustPharmacyStock: (data) => apiRequest('/pharmacy/stock/adjust', { method: 'POST', body: JSON.stringify(data) }),
  listPharmacySuppliers: (q = '') => apiRequest(`/pharmacy/suppliers${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.data.suppliers),
  createPharmacySupplier: (data) => apiRequest('/pharmacy/suppliers', { method: 'POST', body: JSON.stringify(data) }),
  updatePharmacySupplier: (id, data) => apiRequest(`/pharmacy/suppliers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listPharmacyPOs: () => apiRequest('/pharmacy/purchase-orders').then((r) => r.data.purchaseOrders),
  createPharmacyPO: (data) => apiRequest('/pharmacy/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  updatePharmacyPOStatus: (id, data) => apiRequest(`/pharmacy/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  receivePharmacyPOStock: (id, data) => apiRequest(`/pharmacy/purchase-orders/${id}/receive`, { method: 'POST', body: JSON.stringify(data) }),
  listPharmacyReturns: () => apiRequest('/pharmacy/returns').then((r) => r.data.returns),
  returnMedicine: (data) => apiRequest('/pharmacy/returns', { method: 'POST', body: JSON.stringify(data) }),
  inspectPharmacyReturn: (id, data) => apiRequest(`/pharmacy/returns/${id}/inspect`, { method: 'PATCH', body: JSON.stringify(data) }),
  getPharmacyReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/pharmacy/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  listInvoices: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/billing/invoices${query ? `?${query}` : ''}`).then((r) => r.data.invoices);
  },
  createInvoice: (data) => apiRequest('/billing/invoices', { method: 'POST', body: JSON.stringify(data) }),
  updateDraftInvoice: (id, data) => apiRequest(`/billing/invoices/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  cancelInvoice: (id, reason) => apiRequest(`/billing/invoices/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  recordPayment: (data) => apiRequest('/billing/payments', { method: 'POST', body: JSON.stringify(data) }),
  listReceipts: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/billing/receipts${query ? `?${query}` : ''}`).then((r) => r.data.receipts);
  },
  listBillingServices: () => apiRequest('/billing/services').then((r) => r.data.services),
  upsertBillingService: (data) => apiRequest('/billing/services', { method: 'POST', body: JSON.stringify(data) }),
  searchBillingPatients: (q = '') => apiRequest(`/billing/patients${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.data.patients),
  getPatientBillingProfile: (id) => apiRequest(`/billing/patients/${id}`).then((r) => r.data),
  listExpenses: () => apiRequest('/billing/expenses').then((r) => r.data.expenses),
  createExpense: (data) => apiRequest('/billing/expenses', { method: 'POST', body: JSON.stringify(data) }),
  decideExpense: (id, data) => apiRequest(`/billing/expenses/${id}/decision`, { method: 'PATCH', body: JSON.stringify(data) }),
  listProviders: () => apiRequest('/billing/providers').then((r) => r.data.providers),
  createProvider: (data) => apiRequest('/billing/providers', { method: 'POST', body: JSON.stringify(data) }),
  listPatientPolicies: () => apiRequest('/billing/policies').then((r) => r.data.policies),
  upsertPatientPolicy: (data) => apiRequest('/billing/policies', { method: 'POST', body: JSON.stringify(data) }),
  listClaims: () => apiRequest('/billing/insurance-claims').then((r) => r.data),
  createClaim: (data) => apiRequest('/billing/insurance-claims', { method: 'POST', body: JSON.stringify(data) }),
  updateClaimStatus: (id, data) => apiRequest(`/billing/insurance-claims/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  listRefunds: () => apiRequest('/billing/refunds').then((r) => r.data),
  requestRefund: (data) => apiRequest('/billing/refunds/request', { method: 'POST', body: JSON.stringify(data) }),
  decideRefund: (id, data) => apiRequest(`/billing/refunds/${id}/decision`, { method: 'PATCH', body: JSON.stringify(data) }),
  getTaxDiscountConfig: () => apiRequest('/billing/tax-config').then((r) => r.data.config),
  updateTaxDiscountConfig: (data) => apiRequest('/billing/tax-config', { method: 'PUT', body: JSON.stringify(data) }),
  getFinanceReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/billing/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  // Phase 10 Patient Portal APIs
  getPatientSelfProfile: () => apiRequest('/patient-portal/profile').then((r) => r.data),
  registerPatientSelfProfile: (data) => apiRequest('/patient-portal/profile/register', { method: 'POST', body: JSON.stringify(data) }),
  updatePatientSelfProfile: (data) => apiRequest('/patient-portal/profile', { method: 'PATCH', body: JSON.stringify(data) }),
  listPatientBookableDoctors: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/patient-portal/doctors${query ? `?${query}` : ''}`).then((r) => r.data);
  },
  listPatientOwnAppointments: () => apiRequest('/patient-portal/appointments').then((r) => r.data),
  bookPatientOwnAppointment: (data) => apiRequest('/patient-portal/appointments', { method: 'POST', body: JSON.stringify(data) }),
  reschedulePatientOwnAppointment: (id, data) =>
    apiRequest(`/patient-portal/appointments/${id}/reschedule`, { method: 'PATCH', body: JSON.stringify(data) }),
  cancelPatientOwnAppointment: (id, reason) =>
    apiRequest(`/patient-portal/appointments/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }),
  getPatientMedicalRecords: () => apiRequest('/patient-portal/medical-records').then((r) => r.data),
  getPatientDiagnosticReports: () => apiRequest('/patient-portal/diagnostic-reports').then((r) => r.data),
  listPatientNotifications: () => apiRequest('/patient-portal/notifications').then((r) => r.data.notifications),

  listBranches: () => apiRequest('/admin/branches').then((r) => r.data.branches),
  createBranch: (data) => apiRequest('/admin/branches', { method: 'POST', body: JSON.stringify(data) }),
  listDepartments: () => apiRequest('/admin/departments').then((r) => r.data.departments),
  createDepartment: (data) => apiRequest('/admin/departments', { method: 'POST', body: JSON.stringify(data) }),
  listUsers: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/admin/users${query ? `?${query}` : ''}`).then((r) => r.data.users);
  },
  createUser: (data) => apiRequest('/admin/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (id, data) => apiRequest(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  updateUserStatus: (id, isActive) =>
    apiRequest(`/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
  adminResetUserPassword: (id, newPassword) =>
    apiRequest(`/admin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),
  listRolesMatrix: () => apiRequest('/admin/roles').then((r) => r.data.roles),
  updateRolePermissions: (data) => apiRequest('/admin/roles/permissions', { method: 'PUT', body: JSON.stringify(data) }),
  listAuditLogs: () => apiRequest('/admin/audit-logs').then((r) => r.data.logs),

  // Phase 5 Super Admin APIs
  listStaff: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/admin/staff${query ? `?${query}` : ''}`).then((r) => r.data.staff);
  },
  createStaff: (data) => apiRequest('/admin/staff', { method: 'POST', body: JSON.stringify(data) }),
  updateStaff: (id, data) => apiRequest(`/admin/staff/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getStaffActivity: (id) => apiRequest(`/admin/staff/${id}/activity`).then((r) => r.data.logs),

  listDepartmentsFull: () => apiRequest('/admin/departments/full').then((r) => r.data),
  updateDepartment: (id, data) => apiRequest(`/admin/departments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteDepartment: (id, reassignDepartmentId = '') =>
    apiRequest(`/admin/departments/${id}${reassignDepartmentId ? `?reassignDepartmentId=${encodeURIComponent(reassignDepartmentId)}` : ''}`, {
      method: 'DELETE',
    }),
  createSpecialization: (data) => apiRequest('/admin/specializations', { method: 'POST', body: JSON.stringify(data) }),

  createWard: (data) => apiRequest('/admin/wards', { method: 'POST', body: JSON.stringify(data) }),
  createRoom: (data) => apiRequest('/admin/rooms', { method: 'POST', body: JSON.stringify(data) }),
  createBed: (data) => apiRequest('/admin/beds', { method: 'POST', body: JSON.stringify(data) }),
  updateBedDetails: (id, data) => apiRequest(`/admin/beds/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listBedAllocations: () => apiRequest('/admin/bed-allocations').then((r) => r.data.allocations),

  getInventoryOverview: () => apiRequest('/admin/inventory-overview').then((r) => r.data),
  createInventoryItem: (data) => apiRequest('/admin/inventory-items', { method: 'POST', body: JSON.stringify(data) }),
  recordStockMovement: (data) => apiRequest('/admin/inventory-movements', { method: 'POST', body: JSON.stringify(data) }),
  createSupplier: (data) => apiRequest('/admin/suppliers', { method: 'POST', body: JSON.stringify(data) }),
  createPurchaseOrder: (data) => apiRequest('/admin/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),

  getLabOverview: () => apiRequest('/admin/lab-overview').then((r) => r.data),
  createLabCatalogItem: (data) => apiRequest('/admin/lab-catalog', { method: 'POST', body: JSON.stringify(data) }),

  getFinanceOverview: () => apiRequest('/admin/finance-overview').then((r) => r.data),
  generateAdminReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/admin/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  listAllNotifications: () => apiRequest('/admin/notifications').then((r) => r.data.notifications),
  createNotificationBroadcast: (data) => apiRequest('/admin/notifications', { method: 'POST', body: JSON.stringify(data) }),

  getHospitalSettings: () => apiRequest('/admin/hospital-settings').then((r) => r.data),
  updateHospitalSettings: (data) => apiRequest('/admin/hospital-settings', { method: 'PUT', body: JSON.stringify(data) }),

  // Phase 6 Reception APIs
  rescheduleAppointment: (id, data) =>
    apiRequest(`/reception/appointments/${id}/reschedule`, { method: 'PATCH', body: JSON.stringify(data) }),
  checkInAppointment: (id) => apiRequest(`/reception/appointments/${id}/check-in`, { method: 'POST' }),
  registerWalkIn: (data) => apiRequest('/reception/walk-in', { method: 'POST', body: JSON.stringify(data) }),
  getLiveQueue: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/reception/queue${query ? `?${query}` : ''}`).then((r) => r.data);
  },
  performQueueAction: (data) => apiRequest('/reception/queue/action', { method: 'POST', body: JSON.stringify(data) }),
  listReceptionDoctors: () => apiRequest('/reception/doctors').then((r) => r.data.doctors),
  coordinateDischarge: (id) => apiRequest(`/reception/admissions/${id}/request-discharge`, { method: 'PATCH' }),
  getReceptionReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/reception/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  // Phase 8 Nurse Portal APIs
  listNursePatients: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/nurse/patients${query ? `?${query}` : ''}`).then((r) => r.data.patients);
  },
  getNursePatientChart: (id) => apiRequest(`/nurse/patients/${id}`).then((r) => r.data.patient),
  getNursePatientVitals: (patientId) => apiRequest(`/nurse/vitals/${patientId}`).then((r) => r.data),
  recordNurseVitals: (data) => apiRequest('/nurse/vitals', { method: 'POST', body: JSON.stringify(data) }),
  listNurseMedications: (admissionId = '') =>
    apiRequest(`/nurse/medications${admissionId ? `?admissionId=${encodeURIComponent(admissionId)}` : ''}`).then((r) => r.data),
  administerNurseMedication: (data) => apiRequest('/nurse/medications/administer', { method: 'POST', body: JSON.stringify(data) }),
  listNurseCarePlans: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/nurse/care-plans${query ? `?${query}` : ''}`).then((r) => r.data.carePlans);
  },
  createNurseCarePlan: (data) => apiRequest('/nurse/care-plans', { method: 'POST', body: JSON.stringify(data) }),
  updateNurseCarePlan: (id, data) => apiRequest(`/nurse/care-plans/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listNurseDoctorInstructions: () => apiRequest('/nurse/instructions').then((r) => r.data.instructions),
  acknowledgeNurseInstruction: (id, data) =>
    apiRequest(`/nurse/instructions/${id}/acknowledge`, { method: 'PATCH', body: JSON.stringify(data) }),
  getNurseWardsOverview: () => apiRequest('/nurse/wards').then((r) => r.data),
  listNurseTasks: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/nurse/tasks${query ? `?${query}` : ''}`).then((r) => r.data.tasks);
  },
  createNurseTask: (data) => apiRequest('/nurse/tasks', { method: 'POST', body: JSON.stringify(data) }),
  updateNurseTask: (id, data) => apiRequest(`/nurse/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listNurseShiftHandovers: () => apiRequest('/nurse/handovers').then((r) => r.data),
  createNurseShiftHandover: (data) => apiRequest('/nurse/handovers', { method: 'POST', body: JSON.stringify(data) }),
  listNurseEmergencyAlerts: () => apiRequest('/nurse/emergencies').then((r) => r.data),
  escalateNurseEmergency: (id, data) => apiRequest(`/nurse/emergencies/${id}/escalate`, { method: 'POST', body: JSON.stringify(data) }),
  listNurseAdmissionsSupport: () => apiRequest('/nurse/admissions').then((r) => r.data.admissions),
  recordNurseAdmissionAssessment: (id, data) =>
    apiRequest(`/nurse/admissions/${id}/assessment`, { method: 'POST', body: JSON.stringify(data) }),
  updateNurseDischargePrep: (id, data) =>
    apiRequest(`/nurse/admissions/${id}/discharge-prep`, { method: 'PATCH', body: JSON.stringify(data) }),
  listNurseNotifications: () => apiRequest('/nurse/notifications').then((r) => r.data.notifications),
  getNurseReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/nurse/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  listBloodBank: () => apiRequest('/blood-bank/units').then((r) => r.data.units),
  createBloodUnit: (data) => apiRequest('/blood-bank/units', { method: 'POST', body: JSON.stringify(data) }),
  updateBloodUnit: (id, data) => apiRequest(`/blood-bank/units/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listClinicalPrescriptions: (patientId = '') =>
    apiRequest(`/clinical/prescriptions${patientId ? `?patientId=${encodeURIComponent(patientId)}` : ''}`).then((r) => r.data.prescriptions),
  createClinicalPrescription: (data) => apiRequest('/clinical/prescriptions', { method: 'POST', body: JSON.stringify(data) }),
  listClinicalMedicalRecords: (patientId = '') =>
    apiRequest(`/clinical/medical-records${patientId ? `?patientId=${encodeURIComponent(patientId)}` : ''}`).then((r) => r.data),
  createClinicalRecordEntry: (data) => apiRequest('/clinical/medical-records', { method: 'POST', body: JSON.stringify(data) }),
  listAmbulanceFleet: () => apiRequest('/ambulance/fleet').then((r) => r.data),
  listOperationTheatres: () => apiRequest('/operation-theatre/schedule').then((r) => r.data),

  listModuleRecords: (slug, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/modules/${slug}/records${query ? `?${query}` : ''}`).then((r) => r.data);
  },
  createModuleRecord: (slug, data) => apiRequest(`/modules/${slug}/records`, { method: 'POST', body: JSON.stringify(data) }),
  updateModuleRecord: (slug, id, data) => apiRequest(`/modules/${slug}/records/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteModuleRecord: (slug, id) => apiRequest(`/modules/${slug}/records/${id}`, { method: 'DELETE' }),

  // Phase 14 Complete Inventory, Procurement, Supplier & Asset Management APIs
  getInventoryDashboard: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/inventory/dashboard${query ? `?${query}` : ''}`).then((r) => r.data);
  },
  getInventoryAlerts: () => apiRequest('/inventory/alerts').then((r) => r.data),
  handleInventoryAlertAction: (data) => apiRequest('/inventory/alerts/action', { method: 'POST', body: JSON.stringify(data) }),
  listInventoryCategories: () => apiRequest('/inventory/categories').then((r) => r.data.categories),
  upsertInventoryCategory: (data) => apiRequest('/inventory/categories', { method: 'POST', body: JSON.stringify(data) }),
  listInventoryItems: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/inventory/items${query ? `?${query}` : ''}`).then((r) => r.data.items);
  },
  createInventoryItemFull: (data) => apiRequest('/inventory/items', { method: 'POST', body: JSON.stringify(data) }),
  updateInventoryItemFull: (id, data) => apiRequest(`/inventory/items/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listInventoryBatches: (inventoryItemId = '') =>
    apiRequest(`/inventory/batches${inventoryItemId ? `?inventoryItemId=${encodeURIComponent(inventoryItemId)}` : ''}`).then((r) => r.data.batches),
  createInventoryBatch: (data) => apiRequest('/inventory/batches', { method: 'POST', body: JSON.stringify(data) }),
  updateInventoryBatch: (id, data) => apiRequest(`/inventory/batches/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  listDepartmentStocks: (department = '') =>
    apiRequest(`/inventory/department-stock${department ? `?department=${encodeURIComponent(department)}` : ''}`).then((r) => r.data),
  listInventoryMovements: (movementType = '') =>
    apiRequest(`/inventory/movements${movementType ? `?movementType=${encodeURIComponent(movementType)}` : ''}`).then((r) => r.data.movements),
  recordInventoryStockTxn: (data) => apiRequest('/inventory/stock-transaction', { method: 'POST', body: JSON.stringify(data) }),
  listSuppliersFull: (q = '') => apiRequest(`/inventory/suppliers${q ? `?q=${encodeURIComponent(q)}` : ''}`).then((r) => r.data.suppliers),
  createSupplierFull: (data) => apiRequest('/inventory/suppliers', { method: 'POST', body: JSON.stringify(data) }),
  updateSupplierFull: (id, data) => apiRequest(`/inventory/suppliers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  getSupplierProfile: (id) => apiRequest(`/inventory/suppliers/${id}`).then((r) => r.data.supplier),
  listPurchaseRequests: (status = '') =>
    apiRequest(`/inventory/purchase-requests${status ? `?status=${encodeURIComponent(status)}` : ''}`).then((r) => r.data.purchaseRequests),
  createPurchaseRequest: (data) => apiRequest('/inventory/purchase-requests', { method: 'POST', body: JSON.stringify(data) }),
  decidePurchaseRequest: (id, data) => apiRequest(`/inventory/purchase-requests/${id}/decide`, { method: 'PATCH', body: JSON.stringify(data) }),
  listPurchaseOrdersFull: () => apiRequest('/inventory/purchase-orders').then((r) => r.data.purchaseOrders),
  createPurchaseOrderFull: (data) => apiRequest('/inventory/purchase-orders', { method: 'POST', body: JSON.stringify(data) }),
  updatePurchaseOrderStatusFull: (id, data) => apiRequest(`/inventory/purchase-orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
  listGoodsReceipts: () => apiRequest('/inventory/grn').then((r) => r.data.grns),
  createGoodsReceipt: (data) => apiRequest('/inventory/grn', { method: 'POST', body: JSON.stringify(data) }),
  listSupplierInvoices: () => apiRequest('/inventory/supplier-invoices').then((r) => r.data.invoices),
  createSupplierInvoice: (data) => apiRequest('/inventory/supplier-invoices', { method: 'POST', body: JSON.stringify(data) }),
  recordSupplierPayment: (id, data) => apiRequest(`/inventory/supplier-invoices/${id}/payments`, { method: 'POST', body: JSON.stringify(data) }),
  listAssets: (department = '') =>
    apiRequest(`/inventory/assets${department ? `?department=${encodeURIComponent(department)}` : ''}`).then((r) => r.data.assets),
  createAsset: (data) => apiRequest('/inventory/assets', { method: 'POST', body: JSON.stringify(data) }),
  performAssetAction: (id, data) => apiRequest(`/inventory/assets/${id}/action`, { method: 'POST', body: JSON.stringify(data) }),
  getInventoryReport: (reportType, params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) qs.set(k, String(v));
    });
    const query = qs.toString();
    return apiRequest(`/inventory/reports/${reportType}${query ? `?${query}` : ''}`).then((r) => r.data);
  },

  // Phase 15 Emergency, OT & Ambulance Operations
  updateEmergencyCase: (id, data) => apiRequest(`/emergency/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  upsertOperationTheatre: (data) => apiRequest('/operation-theatre/theatres', { method: 'POST', body: JSON.stringify(data) }),
  scheduleSurgery: (data) => apiRequest('/operation-theatre/surgeries', { method: 'POST', body: JSON.stringify(data) }),
  updateSurgeryWorkflow: (id, data) => apiRequest(`/operation-theatre/surgeries/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  dispatchAmbulance: (data) => apiRequest('/ambulance/dispatch', { method: 'POST', body: JSON.stringify(data) }),
  completeAmbulanceDispatch: (id) => apiRequest(`/ambulance/dispatch/${id}`, { method: 'PATCH' }),
};
