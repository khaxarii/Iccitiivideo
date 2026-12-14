require("dotenv").config();
const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const Database = require("better-sqlite3");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_IDS = new Set((process.env.ADMIN_IDS || "2095737635").split(",").map(x => x.trim()));
const MAX_VIDEO_MB = Number(process.env.MAX_VIDEO_MB || 200);
const DATA_DIR = path.join(__dirname, "data");
const UPLOAD_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

if (!BOT_TOKEN) {
  console.error("Missing BOT_TOKEN. Copy .env.example to .env and add your NEW bot token.");
  process.exit(1);
}

const db = new Database(path.join(DATA_DIR, "videos.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    uploader_id TEXT NOT NULL,
    uploader_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/uploads", express.static(UPLOAD_DIR, { fallthrough: false, immutable: true, maxAge: "1d" }));

// Validate Telegram Mini App initData on the server. Never trust user IDs sent by the browser.
function verifyTelegramInitData(initData) {
  if (!initData || !BOT_TOKEN) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");

  const authDate = Number(params.get("auth_date") || 0);
  const now = Math.floor(Date.now() / 1000);
  if (!authDate || now - authDate > 86400 || authDate > now + 60) return null;

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  const expected = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const user = JSON.parse(params.get("user") || "null");
    if (!user || !user.id) return null;
    return {
      id: String(user.id),
      name: [user.first_name, user.last_name].filter(Boolean).join(" ") || "Telegram user",
      username: user.username || ""
    };
  } catch {
    return null;
  }
}

function requireTelegram(req, res, next) {
  const user = verifyTelegramInitData(req.get("X-Telegram-Init-Data") || "");
  if (!user) return res.status(401).json({ error: "Open this app inside Telegram to sign in." });
  req.telegramUser = user;
  next();
}
function requireAdmin(req, res, next) {
  if (!ADMIN_IDS.has(req.telegramUser.id)) return res.status(403).json({ error: "Admin access only." });
  next();
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype || !file.mimetype.startsWith("video/")) return cb(new Error("Please upload a video file."));
    cb(null, true);
  }
});

app.get("/api/me", requireTelegram, (req, res) => {
  res.json({ user: req.telegramUser, isAdmin: ADMIN_IDS.has(req.telegramUser.id) });
});

app.get("/api/videos", (_req, res) => {
  const rows = db.prepare("SELECT id, title, filename, uploader_name, created_at FROM videos ORDER BY id DESC").all();
  res.json(rows.map(v => ({ ...v, url: `/uploads/${encodeURIComponent(v.filename)}` })));
});

app.post("/api/videos", requireTelegram, upload.single("video"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Choose a video first." });
  const title = String(req.body.title || req.file.originalname).trim().slice(0, 120);
  if (!title) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: "Video title is required." });
  }
  const result = db.prepare(
    "INSERT INTO videos (title, filename, original_name, uploader_id, uploader_name) VALUES (?, ?, ?, ?, ?)"
  ).run(title, req.file.filename, req.file.originalname, req.telegramUser.id, req.telegramUser.name);
  res.status(201).json({ id: result.lastInsertRowid, message: "Video published to the public gallery." });
});

app.delete("/api/videos/:id", requireTelegram, requireAdmin, (req, res) => {
  const row = db.prepare("SELECT filename FROM videos WHERE id = ?").get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: "Video not found." });
  db.prepare("DELETE FROM videos WHERE id = ?").run(Number(req.params.id));
  const filePath = path.join(UPLOAD_DIR, path.basename(row.filename));
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  const status = err instanceof multer.MulterError ? 400 : 400;
  res.status(status).json({ error: err.message || "Upload failed." });
});

app.listen(PORT, () => console.log(`Video Iccitii app listening on port ${PORT}`));
