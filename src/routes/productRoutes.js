// src/routes/productRoutes.js
import { Router } from "express";
import { listProducts, productDetail, addReview } from "../controllers/productController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", listProducts);
router.get("/:slug", productDetail);
router.post("/reviews", requireAuth, addReview);

export default router;
