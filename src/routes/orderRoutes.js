// src/routes/orderRoutes.js
// DUAL DELIVERY MODE: instant & custom orders
import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/authMiddleware.js";
import { checkout, myOrders, orderDetail, downloadInstant, updateBrief, simulatePayment, getSellerOrderItems, startCustomWork, uploadDeliverable, downloadDeliverable } from "../controllers/orderController.js";

const router = Router();

// Setup multer for file upload (memory storage)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max
  },
});

// Checkout & payment
router.post("/checkout", requireAuth, checkout);
router.post("/:orderId/simulate-payment", requireAuth, simulatePayment); // TODO: Remove after Midtrans

// Order management (buyer)
router.get("/mine", requireAuth, myOrders);
router.get("/:id", requireAuth, orderDetail);

// SELLER order management
router.get("/seller/items", requireAuth, getSellerOrderItems);
router.post("/:orderId/items/:itemId/start", requireAuth, startCustomWork);
router.post("/:orderId/items/:itemId/deliverable", requireAuth, upload.single("file"), uploadDeliverable);

// INSTANT delivery
router.get("/:orderId/items/:itemId/download", requireAuth, downloadInstant);

// CUSTOM order (buyer)
router.patch("/items/:itemId/brief", requireAuth, updateBrief);
router.get("/:orderId/items/:itemId/deliverable", requireAuth, downloadDeliverable);

export default router;
