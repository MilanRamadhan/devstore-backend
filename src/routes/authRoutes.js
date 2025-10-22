// src/routes/authRoutes.js
import { Router } from "express";
import { login, register, me, googleLogin } from "../controllers/authController.js";
import { googleAuthUrl, googleCallback } from "../controllers/authGoogleController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

// Test endpoint
router.get("/test", (req, res) => res.json({ success: true, message: "Auth routes working" }));

router.post("/register", register);
router.post("/login", login);
router.get("/me", requireAuth, me);

// Google OAuth routes
router.get("/google", googleAuthUrl); // Redirect flow (old method)
router.get("/google/callback", googleCallback); // Redirect flow callback
router.post("/google", googleLogin); // Credential flow (new method for @react-oauth/google)

export default router;
