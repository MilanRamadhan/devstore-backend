// src/routes/adminRoutes.js
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { listSellerApplications, approveSellerApplication, requireAdmin } from "../controllers/adminController.js";

const router = Router();

// Semua route admin memerlukan auth + admin role
router.use(requireAuth);

// GET /api/admin/seller-applications?status=pending
router.get("/seller-applications", requireAdmin, listSellerApplications);

// PATCH /api/admin/seller-applications/:id
// Body: { action: "approve" | "reject" }
router.patch("/seller-applications/:id", requireAdmin, approveSellerApplication);

export default router;
