// src/server.js
import "dotenv/config";
import express from "express";
import cors from "cors";
import morgan from "morgan";

const app = express();
app.use(cors({ origin: true, credentials: false }));
// Increase limit for image uploads (base64 images can be large)
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(morgan("dev"));

import authRoutes from "./routes/authRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import orderRoutes from "./routes/orderRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/admin", adminRoutes);

// src/server.js
app.get("/api/ping", (_, res) => res.json({ ok: true, t: Date.now() }));

app.get("/", (_, res) => res.send("✅ DevStore Backend running"));
app.use((_, res) => res.status(404).json({ ok: false, message: "Route not found" }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 http://localhost:${PORT}`));
