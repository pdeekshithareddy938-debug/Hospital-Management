import { Router } from 'express';
import { z } from 'zod';
import { getPublicHomeData, bookPublicAppointment, submitPublicFeedback } from '../controllers/publicController.js';
import { validateBody } from '../middleware/validateMiddleware.js';

const router = Router();

const publicBookingSchema = z.object({
  firstName: z.string().trim().min(2, 'First name is required.'),
  lastName: z.string().trim().min(2, 'Last name is required.'),
  phone: z.string().trim().min(7, 'Valid phone number is required.'),
  email: z.string().email().optional().or(z.literal('')),
  branchId: z.string().optional(),
  departmentId: z.string().min(1, 'Department is required.'),
  doctorId: z.string().min(1, 'Doctor is required.'),
  scheduledAt: z.string().min(1, 'Preferred date/time is required.'),
  reason: z.string().optional(),
});

const feedbackSchema = z.object({
  authorName: z.string().trim().min(2),
  department: z.string().trim().min(2),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().min(5),
});

router.get('/home', getPublicHomeData);
router.post('/appointments', validateBody(publicBookingSchema), bookPublicAppointment);
router.post('/feedback', validateBody(feedbackSchema), submitPublicFeedback);

export default router;
