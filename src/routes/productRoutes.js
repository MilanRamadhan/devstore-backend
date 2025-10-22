// src/routes/productRoutes.js
import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requireSeller } from "../middleware/roleMiddleware.js";
import {
  listProducts,
  productDetail,
  addReview,
  createProduct,
  myProducts,
  updateProduct,
  setPublish,
  getProductById,
  updateMyProduct,
  addAddon,
  listAddonsBySlug,
  getPublicProductBySlug,
  listMyAddons,
  updateMyAddon,
  deleteMyAddon,
} from "../controllers/productController.js";

const router = Router();

/* Seller endpoints - HARUS DI ATAS route publik untuk menghindari conflict */
router.post("/mine/create", requireAuth, createProduct);
router.get("/mine/list", requireAuth, requireSeller, myProducts);
router.get("/mine/:id", requireAuth, getProductById); // Get product by ID untuk edit
router.patch("/mine/:id", requireAuth, updateMyProduct);
router.post("/mine/:id/addons", requireAuth, addAddon);
router.get("/mine/:id/addons", requireAuth, listMyAddons);
router.patch("/mine/:id/addons/:addonId", requireAuth, updateMyAddon);
router.delete("/mine/:id/addons/:addonId", requireAuth, deleteMyAddon);

/* Katalog publik */
router.get("/", listProducts);
router.get("/:slug", productDetail); // Get by slug (publik)
router.get("/:slug/addons", listAddonsBySlug);

/* Review (butuh login) */
router.post("/reviews", requireAuth, addReview);

/* Legacy/alternative seller endpoints (jika masih dipakai) */
router.post("/", requireAuth, requireSeller, createProduct);
router.patch("/:id", requireAuth, requireSeller, updateProduct);
router.post("/:id/publish", requireAuth, requireSeller, setPublish); // body: { published: true/false }

export default router;
