// src/routes/authRoutes.js
import { Router } from "express";
import { login, register, me } from "../controllers/authController.js";
import { googleAuthUrl, googleCallback } from "../controllers/authGoogleController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

// Test endpoint
router.get("/test", (req, res) => res.json({ success: true, message: "Auth routes working" }));

router.post("/register", register);
router.post("/login", login);
router.get("/me", requireAuth, me);

// Google OAuth routes
router.get("/google", googleAuthUrl);
router.get("/google/callback", googleCallback);

export default router;
