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

/* Katalog publik */
router.get("/mine/list", requireAuth, requireSeller, myProducts);
router.get("/", listProducts);
router.get("/:slug", productDetail);
router.get("/:id", getProductById);
router.get("/:slug/addons", listAddonsBySlug);
router.get("/:slug", getPublicProductBySlug);

/* Review (butuh login) */
router.post("/reviews", requireAuth, addReview);

/* Seller endpoints */
router.post("/mine/create", requireAuth, createProduct);
router.patch("/mine/:id", requireAuth, updateMyProduct);
router.post("/", requireAuth, requireSeller, createProduct);
router.get("/mine/list", requireAuth, requireSeller, myProducts);
router.patch("/:id", requireAuth, requireSeller, updateProduct);
router.post("/:id/publish", requireAuth, requireSeller, setPublish); // body: { published: true/false }
router.post("/mine/:id/addons", requireAuth, addAddon);
router.get("/mine/:id/addons", requireAuth, listMyAddons);
router.patch("/mine/:id/addons/:addonId", requireAuth, updateMyAddon);
router.delete("/mine/:id/addons/:addonId", requireAuth, deleteMyAddon);

export default router;
