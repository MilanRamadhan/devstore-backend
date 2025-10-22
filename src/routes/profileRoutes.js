// src/routes/profileRoutes.js
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { getMyProfile, updateMyProfile, becomeSeller, meProfile, applySeller, getMyApplication, getProfileById } from "../controllers/profileController.js";

const router = Router();

router.get("/me", requireAuth, getMyProfile);
router.patch("/me", requireAuth, updateMyProfile);
router.post("/become-seller", requireAuth, becomeSeller); // Legacy - langsung jadi seller
router.post("/apply-seller", requireAuth, applySeller); // New - submit aplikasi
router.get("/my-application", requireAuth, getMyApplication); // Cek status aplikasi
router.get("/:id", getProfileById); // Public - Get profile by ID (untuk store page)

export default router;
