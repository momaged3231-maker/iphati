import express, { Request, Response } from "express";
import { DatabaseSync } from "node:sqlite";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

// Initialize SQLite database
const dbFile = path.resolve(__dirname, "iphaty.db");
const db = new DatabaseSync(dbFile);

// Setup tables
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    passwordHash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'TECHNICIAN',
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    customer TEXT NOT NULL,
    location TEXT,
    phone TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'PLANNING',
    ownerId TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    brand TEXT,
    model TEXT,
    ipAddress TEXT,
    gateway TEXT,
    vlan TEXT,
    port INTEGER,
    macAddress TEXT,
    notes TEXT,
    projectId TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS credentials (
    id TEXT PRIMARY KEY,
    deviceId TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT 'Admin',
    username TEXT,
    passwordEnc TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    action TEXT NOT NULL,
    details TEXT,
    userId TEXT NOT NULL,
    projectId TEXT,
    createdAt TEXT NOT NULL
  );
`);

// Password Hashing helpers using Node crypto
function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const buf = scryptSync(password, salt, 64);
  return `${salt}:${buf.toString("hex")}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(":");
  if (!salt || !key) return false;
  const hashedBuf = scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, "hex");
  return timingSafeEqual(hashedBuf, keyBuf);
}

// Encryption helpers (AES-256-GCM)
const ENC_KEY_HEX = process.env.SECRET_ENCRYPTION_KEY || randomBytes(32).toString("base64");
function getEncryptionKey(): Buffer {
  let key = Buffer.from(ENC_KEY_HEX, "base64");
  if (key.length !== 32) {
    key = scryptSync(ENC_KEY_HEX, "iphaty-salt", 32);
  }
  return key;
}

function encryptSecret(text: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${tag.toString("base64")}.${encrypted.toString("base64")}`;
}

function decryptSecret(payload: string): string {
  const [ivB64, tagB64, encB64] = payload.split(".");
  if (!ivB64 || !tagB64 || !encB64) return "[فك تشفير متعذر]";
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encB64, "base64")), decipher.final()]);
  return decrypted.toString("utf8");
}

// Seed initial users if empty
const userCountStmt = db.prepare("SELECT COUNT(*) as count FROM users");
const userCountRes = userCountStmt.get() as { count: number };
if (userCountRes.count === 0) {
  const now = new Date().toISOString();
  const insertUser = db.prepare("INSERT INTO users (id, email, name, passwordHash, role, createdAt) VALUES (?, ?, ?, ?, ?, ?)");
  
  insertUser.run("u_admin", "admin@iphaty.local", "مدير النظام (أحمد)", hashPassword("admin123"), "ADMIN", now);
  insertUser.run("u_tech", "tech@iphaty.local", "فني الشبكات (محمود)", hashPassword("tech123"), "TECHNICIAN", now);
  insertUser.run("u_viewer", "viewer@iphaty.local", "مشاهد ومراجع (سارة)", hashPassword("viewer123"), "VIEWER", now);

  // Seed sample project & devices
  const insertProj = db.prepare("INSERT INTO projects (id, name, customer, location, phone, notes, status, ownerId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  insertProj.run("p_1", "مشروع شبكة مستشفى الأمل", "مستشفى الأمل المركزي", "الرياض - الدور الأرضي والسيرفرات", "+966 50 123 4567", "تغطية كاملة مع راوترات سيسكو وسويتشات مركزية وحماية كاميرات المراقبة.", "IN_PROGRESS", "u_admin", now, now);

  const insertDev = db.prepare("INSERT INTO devices (id, name, type, brand, model, ipAddress, gateway, vlan, port, macAddress, notes, projectId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
  insertDev.run("d_1", "الراوتر الرئيسي (Core Router)", "ROUTER", "Cisco", "ISR 4331", "192.168.1.1", "192.168.1.254", "VLAN 10", 24, "00:1A:2B:3C:4D:5E", "الراوتر الأساسي للربط مع مزود الخدمة ISP", "p_1", now, now);
  insertDev.run("d_2", "سويفتش الطابق الأول (Access Switch)", "SWITCH", "TP-Link", "JetStream 24-Port", "192.168.1.2", "192.168.1.1", "VLAN 20", 24, "AA:BB:CC:DD:EE:FF", "توزيع نقاط الشبكة والأجهزة الطبية", "p_1", now, now);
  insertDev.run("d_3", "كاميرات المراقبة NVR", "NVR", "Hikvision", "DS-7616NI", "192.168.1.50", "192.168.1.1", "VLAN 30", 16, "11:22:33:44:55:66", "جهاز تسجيل الكاميرات الأمني", "p_1", now, now);

  const insertCred = db.prepare("INSERT INTO credentials (id, deviceId, label, username, passwordEnc, createdAt) VALUES (?, ?, ?, ?, ?, ?)");
  insertCred.run("c_1", "d_1", "Admin", "admin", encryptSecret("CiscoSecure987!"), now);
  insertCred.run("c_2", "d_2", "SuperAdmin", "root", encryptSecret("TpLinkNet#2026"), now);
  insertCred.run("c_3", "d_3", "Admin", "admin", encryptSecret("HikvisionCam$55"), now);
}

// In-memory simple session store (token -> userId)
const sessions = new Map<string, string>();

// Auth middleware helper
function getUserIdFromReq(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    return sessions.get(token) || null;
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const match = cookieHeader.split(";").map(c => c.trim()).find(c => c.startsWith("iphaty_token="));
    if (match) {
      const token = match.split("=")[1];
      return sessions.get(token) || null;
    }
  }
  return null;
}

// --- API ROUTES ---

// Login
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "البريد الإلكتروني وكلمة المرور مطلوبان" });
  }

  const stmt = db.prepare("SELECT * FROM users WHERE email = ?");
  const user = stmt.get(email.trim().toLowerCase()) as any;

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "البريد الإلكتروني أو كلمة المرور غير صحيحة" });
  }

  const token = randomBytes(32).toString("hex");
  sessions.set(token, user.id);

  res.cookie("iphaty_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 12 * 60 * 60 * 1000,
  });

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

// Logout
app.post("/api/auth/logout", (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    sessions.delete(authHeader.substring(7));
  }
  res.clearCookie("iphaty_token");
  res.json({ success: true });
});

// Current User Me
app.get("/api/auth/me", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const stmt = db.prepare("SELECT id, email, name, role, createdAt FROM users WHERE id = ?");
  const user = stmt.get(userId) as any;
  if (!user) return res.status(401).json({ error: "المستخدم غير موجود" });

  res.json({ user });
});

// List Projects
app.get("/api/projects", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const q = String(req.query.q || "").trim();
  let projects: any[] = [];

  if (q) {
    const stmt = db.prepare(`
      SELECT p.*, u.name as ownerName, 
      (SELECT COUNT(*) FROM devices d WHERE d.projectId = p.id) as deviceCount 
      FROM projects p 
      JOIN users u ON p.ownerId = u.id 
      WHERE p.name LIKE ? OR p.customer LIKE ? OR p.location LIKE ?
      ORDER BY p.updatedAt DESC
    `);
    const likeQuery = `%${q}%`;
    projects = stmt.all(likeQuery, likeQuery, likeQuery);
  } else {
    const stmt = db.prepare(`
      SELECT p.*, u.name as ownerName, 
      (SELECT COUNT(*) FROM devices d WHERE d.projectId = p.id) as deviceCount 
      FROM projects p 
      JOIN users u ON p.ownerId = u.id 
      ORDER BY p.updatedAt DESC
    `);
    projects = stmt.all();
  }

  res.json({ projects });
});

// Create Project
app.post("/api/projects", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const userStmt = db.prepare("SELECT role FROM users WHERE id = ?");
  const user = userStmt.get(userId) as any;
  if (!user || user.role === "VIEWER") {
    return res.status(403).json({ error: "لا تملك صلاحية إنشاء مشروعات" });
  }

  const { name, customer, location, phone, notes, status } = req.body;
  if (!name || !customer) {
    return res.status(400).json({ error: "اسم المشروع واسم العميل حقلان أساسيان" });
  }

  const id = "p_" + randomBytes(8).toString("hex");
  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO projects (id, name, customer, location, phone, notes, status, ownerId, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insert.run(
    id,
    name.trim(),
    customer.trim(),
    location?.trim() || null,
    phone?.trim() || null,
    notes?.trim() || null,
    status || "PLANNING",
    userId,
    now,
    now
  );

  // Audit log
  db.prepare("INSERT INTO audit_logs (id, action, details, userId, projectId, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
    .run("a_" + randomBytes(8).toString("hex"), "PROJECT_CREATED", name.trim(), userId, id, now);

  res.json({ success: true, projectId: id });
});

// Get Project Details & Devices
app.get("/api/projects/:id", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const projStmt = db.prepare("SELECT p.*, u.name as ownerName FROM projects p JOIN users u ON p.ownerId = u.id WHERE p.id = ?");
  const project = projStmt.get(req.params.id) as any;
  if (!project) return res.status(404).json({ error: "المشروع غير موجود" });

  const devStmt = db.prepare(`
    SELECT d.*, 
    (SELECT COUNT(*) FROM credentials c WHERE c.deviceId = d.id) as hasCredential 
    FROM devices d 
    WHERE d.projectId = ? 
    ORDER BY d.createdAt DESC
  `);
  const devices = devStmt.all(project.id);

  res.json({ project, devices });
});

// Add Device to Project
app.post("/api/projects/:id/devices", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const userStmt = db.prepare("SELECT role FROM users WHERE id = ?");
  const user = userStmt.get(userId) as any;
  if (!user || user.role === "VIEWER") {
    return res.status(403).json({ error: "لا تملك صلاحية إضافة أجهزة" });
  }

  const projectId = req.params.id;
  const projStmt = db.prepare("SELECT id FROM projects WHERE id = ?");
  if (!projStmt.get(projectId)) return res.status(404).json({ error: "المشروع غير موجود" });

  const { name, type, brand, model, ipAddress, gateway, vlan, port, macAddress, notes, username, password } = req.body;
  if (!name || !type) {
    return res.status(400).json({ error: "اسم الجهاز ونوعه مطلوبان" });
  }

  const deviceId = "d_" + randomBytes(8).toString("hex");
  const now = new Date().toISOString();

  const insertDev = db.prepare(`
    INSERT INTO devices (id, name, type, brand, model, ipAddress, gateway, vlan, port, macAddress, notes, projectId, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertDev.run(
    deviceId,
    name.trim(),
    type,
    brand?.trim() || null,
    model?.trim() || null,
    ipAddress?.trim() || null,
    gateway?.trim() || null,
    vlan?.trim() || null,
    port ? Number(port) : null,
    macAddress?.trim() || null,
    notes?.trim() || null,
    projectId,
    now,
    now
  );

  if (username || password) {
    const credId = "c_" + randomBytes(8).toString("hex");
    const encPass = encryptSecret(password || "");
    db.prepare("INSERT INTO credentials (id, deviceId, label, username, passwordEnc, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
      .run(credId, deviceId, "Admin", username?.trim() || "admin", encPass, now);
  }

  db.prepare("INSERT INTO audit_logs (id, action, details, userId, projectId, createdAt) VALUES (?, ?, ?, ?, ?, ?)")
    .run("a_" + randomBytes(8).toString("hex"), "DEVICE_CREATED", `${name} (${ipAddress || "بدون IP"})`, userId, projectId, now);

  res.json({ success: true, deviceId });
});

// Reveal Password
app.post("/api/devices/:id/reveal", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const userStmt = db.prepare("SELECT role FROM users WHERE id = ?");
  const user = userStmt.get(userId) as any;
  if (!user || user.role === "VIEWER") {
    return res.status(403).json({ error: "المشاهدون لا يُسمح لهم بكشف كلمات المرور" });
  }

  const deviceId = req.params.id;
  const credStmt = db.prepare("SELECT * FROM credentials WHERE deviceId = ?");
  const credential = credStmt.get(deviceId) as any;
  if (!credential) return res.status(404).json({ error: "لا توجد كلمة مرور مسجلة لهذا الجهاز" });

  const now = new Date().toISOString();
  db.prepare("INSERT INTO audit_logs (id, action, details, userId, createdAt) VALUES (?, ?, ?, ?, ?)")
    .run("a_" + randomBytes(8).toString("hex"), "PASSWORD_REVEALED", `Device ID: ${deviceId}`, userId, now);

  const plainPassword = decryptSecret(credential.passwordEnc);
  res.json({ password: plainPassword, username: credential.username });
});

// Audit Logs
app.get("/api/audit", (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const userStmt = db.prepare("SELECT role FROM users WHERE id = ?");
  const user = userStmt.get(userId) as any;
  if (!user || user.role !== "ADMIN") {
    return res.status(403).json({ error: "سجلات التدقيق متاحة لمدير النظام فقط" });
  }

  const logs = db.prepare(`
    SELECT a.*, u.name as userName 
    FROM audit_logs a 
    JOIN users u ON a.userId = u.id 
    ORDER BY a.createdAt DESC 
    LIMIT 100
  `).all();

  res.json({ logs });
});

// AI Network Assistant (Gemini)
app.post("/api/ai/diagnose", async (req, res) => {
  const userId = getUserIdFromReq(req);
  if (!userId) return res.status(401).json({ error: "غير مصرح" });

  const { prompt, context } = req.body;
  if (!prompt) return res.status(400).json({ error: "السؤال أو المشكلة مطلوبة" });

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "مفتاح Gemini API غير متوفر. يرجى ضبطه في إعدادات الأمان." });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const systemInstruction = `أنت خبير شبكات محترف ومهندس اتصالات وأنظمة. تساعد فنيي وهندسة الشبكات في تحليل مشاكل الراوترات، عناوين IP، VLANs، إعدادات الأمان، وتكوين الأجهزة. أجب باللغة العربية بأسلوب هندسي دقيق وواضح مع خطوات حل عملية ومباشرة.`;

    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      input: `السياق الحالي للأجهزة أو المشكلة: ${context || "لا يوجد سياق محدد"}\n\nالسؤال/المشكلة: ${prompt}`,
      system_instruction: systemInstruction,
      store: false,
    });

    res.json({ response: interaction.output_text || "لم يتم استلام رد من النموذج." });
  } catch (err: any) {
    console.error("AI Assistant Error:", err);
    res.status(500).json({ error: err.message || "خطأ في الاتصال بمساعد الذكاء الاصطناعي" });
  }
});

// --- VITE MIDDLEWARE SETUP ---
async function startServer() {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);

  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Iphaty server running on port ${PORT}`);
  });
}

startServer();
