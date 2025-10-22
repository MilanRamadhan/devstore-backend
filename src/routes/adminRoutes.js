// src/routes/adminRoutes.js
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireAdmin } from "../middleware/roleMiddleware.js";
import { listSellerApplications, approveSellerApplication, getDashboardStats, listAllUsers, listAllStores } from "../controllers/adminController.js";

const router = Router();

// Semua route admin memerlukan auth + admin role
router.use(requireAuth);
router.use(requireAdmin);

// GET /api/admin/stats - Dashboard statistics
router.get("/stats", getDashboardStats);

// GET /api/admin/seller-applications?status=pending
router.get("/seller-applications", listSellerApplications);

// PATCH /api/admin/seller-applications/:id
// Body: { action: "approve" | "reject" }
router.patch("/seller-applications/:id", approveSellerApplication);

// GET /api/admin/users?role=buyer|seller|admin
router.get("/users", listAllUsers);

// GET /api/admin/stores
router.get("/stores", listAllStores);

export default router;
