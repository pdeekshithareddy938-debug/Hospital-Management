import { Router } from 'express';
import { checkDatabaseConnection } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import authRoutes from './authRoutes.js';
import publicRoutes from './publicRoutes.js';
import adminRoutes from './adminRoutes.js';
import clinicalRoutes from './clinicalRoutes.js';
import diagnosticsPharmacyRoutes from './diagnosticsPharmacyRoutes.js';
import financeRoutes from './financeRoutes.js';
import operationsRoutes from './operationsRoutes.js';
import nurseRoutes from './nurseRoutes.js';
import receptionRoutes from './receptionRoutes.js';
import patientPortalRoutes from './patientPortalRoutes.js';
import pharmacyRoutes from './pharmacyRoutes.js';
import inventoryRoutes from './inventoryRoutes.js';

const router = Router();

router.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const db = await checkDatabaseConnection();
    res.status(200).json({
      success: true,
      service: 'MICRO360 – 360 Degree Hospital Management API',
      status: 'operational',
      timestamp: new Date().toISOString(),
      database: db,
    });
  })
);

router.use('/auth', authRoutes);
router.use('/public', publicRoutes);
router.use('/admin', adminRoutes);
router.use('/', clinicalRoutes);
router.use('/', diagnosticsPharmacyRoutes);
router.use('/billing', financeRoutes);
router.use('/reception', receptionRoutes);
router.use('/nurse', nurseRoutes);
router.use('/patient-portal', patientPortalRoutes);
router.use('/pharmacy', pharmacyRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/', operationsRoutes);

export default router;
