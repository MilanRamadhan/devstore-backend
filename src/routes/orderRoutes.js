// src/routes/orderRoutes.js
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { checkout, myOrders, orderDetail, approveMilestone } from "../controllers/orderController.js";

const router = Router();

router.post("/checkout", requireAuth, checkout);
router.get("/mine", requireAuth, myOrders);
router.get("/:id", requireAuth, orderDetail);
router.post("/milestones/approve", requireAuth, approveMilestone);

export default router;
