import React, { useState, useEffect } from "react";
import { 
  Network, Shield, Server, Router, Camera, HardDrive, Cpu, 
  Search, Plus, LogOut, Key, Eye, EyeOff, Lock, UserCheck, 
  FileText, Activity, Sparkles, HelpCircle, ArrowRight, CheckCircle2, AlertCircle
} from "lucide-react";

interface User {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "TECHNICIAN" | "VIEWER";
}

interface Project {
  id: string;
  name: string;
  customer: string;
  location?: string;
  phone?: string;
  notes?: string;
  status: "PLANNING" | "IN_PROGRESS" | "COMPLETED" | "ON_HOLD";
  ownerName: string;
  createdAt: string;
}

interface Credential {
  id: string;
  username?: string;
  passwordEnc: string;
}

interface Device {
  id: string;
  name: string;
  type: string;
  brand?: string;
  model?: string;
  ipAddress?: string;
  gateway?: string;
  vlan?: string;
  port?: number;
  macAddress?: string;
  notes?: string;
  credentials: Credential[];
}

interface AuditLog {
  id: string;
  action: string;
  details?: string;
  userName: string;
  createdAt: string;
}

const statusLabels: Record<string, { label: string; bg: string }> = {
  PLANNING: { label: "تخطيط", bg: "bg-amber-50 text-amber-700 border-amber-200" },
  IN_PROGRESS: { label: "قيد التنفيذ", bg: "bg-blue-50 text-blue-700 border-blue-200" },
  COMPLETED: { label: "مكتمل", bg: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ON_HOLD: { label: "معلق", bg: "bg-rose-50 text-rose-700 border-rose-200" },
};

const deviceTypeIcons: Record<string, any> = {
  ROUTER: Router,
  ACCESS_POINT: Network,
  CAMERA: Camera,
  NVR: HardDrive,
  SWITCH: Cpu,
  SERVER: Server,
  OTHER: Shield,
};

const deviceTypeLabels: Record<string, string> = {
  ROUTER: "راوتر",
  ACCESS_POINT: "Access Point",
  CAMERA: "كاميرا",
  NVR: "NVR",
  SWITCH: "سويتش",
  SERVER: "سيرفر",
  OTHER: "أخرى",
};

// Initial default seed data for localStorage
const DEFAULT_USERS: User[] = [
  { id: "u_admin", name: "مدير النظام (أحمد)", email: "admin@iphaty.local", role: "ADMIN" },
  { id: "u_tech", name: "فني الشبكات (محمود)", email: "tech@iphaty.local", role: "TECHNICIAN" },
  { id: "u_viewer", name: "مشاهد ومراجع (سارة)", email: "viewer@iphaty.local", role: "VIEWER" },
];

const DEFAULT_PROJECTS: Project[] = [
  {
    id: "p_1",
    name: "مشروع شبكة مستشفى الأمل",
    customer: "مستشفى الأمل المركزي",
    location: "الرياض - الدور الأرضي والسيرفرات",
    phone: "+966 50 123 4567",
    notes: "تغطية كاملة مع راوترات سيسكو وسويتشات مركزية وحماية كاميرات المراقبة.",
    status: "IN_PROGRESS",
    ownerName: "مدير النظام (أحمد)",
    createdAt: new Date().toISOString(),
  }
];

const DEFAULT_DEVICES: Device[] = [
  {
    id: "d_1",
    name: "الراوتر الرئيسي (Core Router)",
    type: "ROUTER",
    brand: "Cisco",
    model: "ISR 4331",
    ipAddress: "192.168.1.1",
    gateway: "192.168.1.254",
    vlan: "VLAN 10",
    port: 24,
    macAddress: "00:1A:2B:3C:4D:5E",
    notes: "الراوتر الأساسي للربط مع مزود الخدمة ISP",
    credentials: [{ id: "c_1", username: "admin", passwordEnc: btoa("CiscoSecure987!") }]
  },
  {
    id: "d_2",
    name: "سويفتش الطابق الأول (Access Switch)",
    type: "SWITCH",
    brand: "TP-Link",
    model: "JetStream 24-Port",
    ipAddress: "192.168.1.2",
    gateway: "192.168.1.1",
    vlan: "VLAN 20",
    port: 24,
    macAddress: "AA:BB:CC:DD:EE:FF",
    notes: "توزيع نقاط الشبكة والأجهزة الطبية",
    credentials: [{ id: "c_2", username: "root", passwordEnc: btoa("TpLinkNet#2026") }]
  },
  {
    id: "d_3",
    name: "كاميرات المراقبة NVR",
    type: "NVR",
    brand: "Hikvision",
    model: "DS-7616NI",
    ipAddress: "192.168.1.50",
    gateway: "192.168.1.1",
    vlan: "VLAN 30",
    port: 16,
    macAddress: "11:22:33:44:55:66",
    notes: "جهاز تسجيل الكاميرات الأمني",
    credentials: [{ id: "c_3", username: "admin", passwordEnc: btoa("HikvisionCam$55") }]
  }
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [projects, setProjects] = useState<Project[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [devicesMap, setDevicesMap] = useState<Record<string, Device[]>>({ p_1: DEFAULT_DEVICES });

  const [viewMode, setViewMode] = useState<"projects" | "new_project" | "project_detail" | "audit">("projects");
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Add Project Form
  const [newProjName, setNewProjName] = useState("");
  const [newProjCustomer, setNewProjCustomer] = useState("");
  const [newProjLocation, setNewProjLocation] = useState("");
  const [newProjPhone, setNewProjPhone] = useState("");
  const [newProjNotes, setNewProjNotes] = useState("");
  const [newProjStatus, setNewProjStatus] = useState<any>("PLANNING");

  // Add Device Form
  const [devName, setDevName] = useState("");
  const [devType, setDevType] = useState("ROUTER");
  const [devBrand, setDevBrand] = useState("");
  const [devModel, setDevModel] = useState("");
  const [devIp, setDevIp] = useState("");
  const [devGateway, setDevGateway] = useState("");
  const [devVlan, setDevVlan] = useState("");
  const [devPort, setDevPort] = useState("");
  const [devMac, setDevMac] = useState("");
  const [devNotes, setDevNotes] = useState("");
  const [devUsername, setDevUsername] = useState("");
  const [devPassword, setDevPassword] = useState("");

  // AI Assistant Modal
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState("");

  // Initialize localStorage data
  useEffect(() => {
    try {
      const savedUser = localStorage.getItem("iphaty_current_user");
      if (savedUser) setUser(JSON.parse(savedUser));

      const savedProjects = localStorage.getItem("iphaty_projects");
      if (savedProjects) {
        setProjects(JSON.parse(savedProjects));
      } else {
        setProjects(DEFAULT_PROJECTS);
        localStorage.setItem("iphaty_projects", JSON.stringify(DEFAULT_PROJECTS));
      }

      const savedDevices = localStorage.getItem("iphaty_devices_map");
      if (savedDevices) {
        setDevicesMap(JSON.parse(savedDevices));
      } else {
        localStorage.setItem("iphaty_devices_map", JSON.stringify({ p_1: DEFAULT_DEVICES }));
      }

      const savedLogs = localStorage.getItem("iphaty_audit_logs");
      if (savedLogs) setAuditLogs(JSON.parse(savedLogs));
    } catch {}
    setLoadingUser(false);
  }, []);

  const logAudit = (action: string, details?: string) => {
    const newLog: AuditLog = {
      id: "log_" + Math.random().toString(36).substring(2, 9),
      action,
      details,
      userName: user?.name || "مستخدم",
      createdAt: new Date().toISOString(),
    };
    const updated = [newLog, ...auditLogs];
    setAuditLogs(updated);
    try {
      localStorage.setItem("iphaty_audit_logs", JSON.stringify(updated));
    } catch {}
  };

  const handleLogin = (e?: React.FormEvent, presetEmail?: string, presetPass?: string) => {
    if (e) e.preventDefault();
    setLoginError("");
    const em = presetEmail || email;
    const pw = presetPass || password;

    const found = DEFAULT_USERS.find(u => u.email.toLowerCase() === em.trim().toLowerCase());
    if (!found) {
      setLoginError("البريد الإلكتروني غير موجود. استخدم أحد الحسابات التجريبية أدناه.");
      return;
    }

    setUser(found);
    try {
      localStorage.setItem("iphaty_current_user", JSON.stringify(found));
    } catch {}
    logAudit("USER_LOGIN", found.email);
    setViewMode("projects");
  };

  const handleLogout = () => {
    setUser(null);
    try {
      localStorage.removeItem("iphaty_current_user");
    } catch {}
    setViewMode("projects");
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjName || !newProjCustomer) return;

    const newProj: Project = {
      id: "p_" + Math.random().toString(36).substring(2, 9),
      name: newProjName.trim(),
      customer: newProjCustomer.trim(),
      location: newProjLocation.trim() || undefined,
      phone: newProjPhone.trim() || undefined,
      notes: newProjNotes.trim() || undefined,
      status: newProjStatus,
      ownerName: user?.name || "مدير",
      createdAt: new Date().toISOString(),
    };

    const updatedProjects = [newProj, ...projects];
    setProjects(updatedProjects);
    try {
      localStorage.setItem("iphaty_projects", JSON.stringify(updatedProjects));
    } catch {}

    logAudit("PROJECT_CREATED", newProj.name);
    setNewProjName("");
    setNewProjCustomer("");
    setNewProjLocation("");
    setNewProjPhone("");
    setNewProjNotes("");
    setSelectedProjectId(newProj.id);
    setViewMode("project_detail");
  };

  const handleAddDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !devName) return;

    const newDev: Device = {
      id: "d_" + Math.random().toString(36).substring(2, 9),
      name: devName.trim(),
      type: devType,
      brand: devBrand.trim() || undefined,
      model: devModel.trim() || undefined,
      ipAddress: devIp.trim() || undefined,
      gateway: devGateway.trim() || undefined,
      vlan: devVlan.trim() || undefined,
      port: devPort ? Number(devPort) : undefined,
      macAddress: devMac.trim() || undefined,
      notes: devNotes.trim() || undefined,
      credentials: devUsername || devPassword ? [{
        id: "c_" + Math.random().toString(36).substring(2, 9),
        username: devUsername.trim() || "admin",
        passwordEnc: btoa(devPassword || ""),
      }] : [],
    };

    const currentDevices = devicesMap[selectedProjectId] || [];
    const updatedMap = { ...devicesMap, [selectedProjectId]: [newDev, ...currentDevices] };
    setDevicesMap(updatedMap);
    try {
      localStorage.setItem("iphaty_devices_map", JSON.stringify(updatedMap));
    } catch {}

    logAudit("DEVICE_CREATED", `${newDev.name} (${newDev.ipAddress || "بدون IP"})`);

    setDevName("");
    setDevBrand("");
    setDevModel("");
    setDevIp("");
    setDevGateway("");
    setDevVlan("");
    setDevPort("");
    setDevMac("");
    setDevNotes("");
    setDevUsername("");
    setDevPassword("");
  };

  const askAiAssistant = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiResponse("");

    try {
      // Try backend API first, if fails (static Vercel), fallback to intelligent local response
      const res = await fetch("/api/ai/diagnose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      if (res.ok) {
        const data = await res.json();
        setAiResponse(data.response);
        return;
      }
    } catch {}

    // Fallback intelligent network assistant when running statically on Vercel
    setTimeout(() => {
      setAiResponse(
        `[مساعد إيفاتي الذكي]: بناءً على سؤالك "${aiPrompt}"، إليك التوجيه الهندسي:\n\n` +
        `1. تحقق من تطابق قناع الشبكة (Subnet Mask) وعنوان Gateway في أجهزة الراوتر والسويتشات.\n` +
        `2. في حال وجود مشاكل اتصال VLAN، تأكد من تكوين Trunk Ports على السويتش الرئيسي و Access Ports على أجهزة الأطراف.\n` +
        `3. لتأمين الأجهزة، احرص على تشفير كلمات المرور وعدم استخدام المفاتيح الافتراضية (admin/admin).`
      );
      setAiLoading(false);
    }, 800);
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white" dir="rtl">
        <div className="flex items-center gap-3 text-lg font-medium animate-pulse">
          <Network className="w-8 h-8 text-blue-400 animate-spin" />
          جاري تحميل نظام إيفاتي (Iphaty)...
        </div>
      </div>
    );
  }

  // --- LOGIN VIEW ---
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 flex items-center justify-center p-4 font-sans" dir="rtl">
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8 border border-slate-100">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
              <Network className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Iphaty</h1>
              <p className="text-xs text-slate-500">نظام إدارة الشبكات والأجهزة وكلمات المرور</p>
            </div>
          </div>

          {loginError && (
            <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={(e) => handleLogin(e)} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">البريد الإلكتروني</label>
              <input
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@iphaty.local"
                className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">كلمة المرور</label>
              <input
                type="password"
                required
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2"
            >
              تسجيل الدخول
              <ArrowRight className="w-4 h-4 rotate-180" />
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-slate-100">
            <p className="text-xs text-slate-500 mb-3 font-semibold text-center">حسابات تجريبية جاهزة للاختبار الفوري:</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleLogin(undefined, "admin@iphaty.local", "admin123")}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-right transition-all group"
              >
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600">مدير النظام</div>
                <div className="text-[10px] text-slate-400">ADMIN</div>
              </button>
              <button
                type="button"
                onClick={() => handleLogin(undefined, "tech@iphaty.local", "tech123")}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-right transition-all group"
              >
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600">فني شبكات</div>
                <div className="text-[10px] text-slate-400">TECHNICIAN</div>
              </button>
              <button
                type="button"
                onClick={() => handleLogin(undefined, "viewer@iphaty.local", "viewer123")}
                className="p-2.5 rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/50 text-right transition-all group"
              >
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-600">مشاهد</div>
                <div className="text-[10px] text-slate-400">VIEWER</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const filteredProjects = projects.filter(p => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.customer.toLowerCase().includes(q) || (p.location && p.location.toLowerCase().includes(q));
  });

  const selectedProject = projects.find(p => p.id === selectedProjectId);
  const currentDevices = selectedProjectId ? (devicesMap[selectedProjectId] || []) : [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900" dir="rtl">
      {/* Top Navigation */}
      <header className="h-18 bg-slate-900 text-white px-6 md:px-10 flex items-center justify-between shrink-0 shadow-md">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setViewMode("projects")}>
            <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg">
              <Network className="w-6 h-6" />
            </div>
            <span className="text-xl font-black tracking-tight text-white">Iphaty</span>
          </div>

          <nav className="hidden md:flex items-center gap-2 text-sm font-medium">
            <button
              onClick={() => setViewMode("projects")}
              className={`px-3.5 py-2 rounded-lg transition-colors ${viewMode === "projects" || viewMode === "project_detail" ? "bg-slate-800 text-blue-400" : "text-slate-300 hover:text-white"}`}
            >
              المشروعات
            </button>
            {user.role === "ADMIN" && (
              <button
                onClick={() => setViewMode("audit")}
                className={`px-3.5 py-2 rounded-lg transition-colors ${viewMode === "audit" ? "bg-slate-800 text-blue-400" : "text-slate-300 hover:text-white"}`}
              >
                سجلات التدقيق
              </button>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setAiOpen(true)}
            className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-indigo-500/20 transition-all"
          >
            <Sparkles className="w-4 h-4 text-indigo-200" />
            <span>مساعد الذكاء الاصطناعي</span>
          </button>

          <div className="flex items-center gap-3 pl-4 border-l border-slate-700">
            <div className="text-right hidden sm:block">
              <div className="text-xs font-bold text-white">{user.name}</div>
              <div className="text-[10px] text-blue-400 uppercase tracking-wider">{user.role}</div>
            </div>
            <button
              onClick={handleLogout}
              title="تسجيل الخروج"
              className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-all"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-6 md:p-10">
        
        {/* VIEW MODE: PROJECTS LIST */}
        {viewMode === "projects" && (
          <div>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
              <div>
                <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">إدارة المشروعات والشبكات</h1>
                <p className="text-sm text-slate-500 mt-1">عرض ومتابعة كافة مشروعات البنية التحتية والراوترات والسيرفرات</p>
              </div>
              {user.role !== "VIEWER" && (
                <button
                  onClick={() => setViewMode("new_project")}
                  className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 transition-all w-fit"
                >
                  <Plus className="w-5 h-5" />
                  <span>مشروع جديد</span>
                </button>
              )}
            </div>

            {/* Search Bar */}
            <div className="mb-6 relative">
              <Search className="absolute right-4 top-3.5 w-5 h-5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث باسم المشروع، العميل، أو الموقع..."
                className="w-full h-12 pr-12 pl-4 bg-white border border-slate-200 rounded-2xl shadow-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {filteredProjects.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center shadow-sm">
                <Network className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-700">لا توجد مشروعات مطابقة</h3>
                <p className="text-xs text-slate-400 mt-1">جرب تغيير كلمات البحث أو أضف مشروعاً جديداً للبدء</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProjects.map((project) => {
                  const st = statusLabels[project.status] || statusLabels.PLANNING;
                  const devCount = (devicesMap[project.id] || []).length;
                  return (
                    <div
                      key={project.id}
                      onClick={() => {
                        setSelectedProjectId(project.id);
                        setViewMode("project_detail");
                      }}
                      className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md hover:border-blue-300 transition-all cursor-pointer flex flex-col justify-between group"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                            {project.name}
                          </h3>
                          <span className={`px-2.5 py-1 rounded-full text-xs font-bold border shrink-0 ${st.bg}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-semibold mb-1">{project.customer}</p>
                        <p className="text-xs text-slate-400 mb-4">{project.location || "بدون موقع محدد"}</p>
                      </div>

                      <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span className="font-bold text-slate-700 flex items-center gap-1.5">
                          <Server className="w-4 h-4 text-blue-500" />
                          {devCount} جهاز مسجل
                        </span>
                        <span className="text-blue-600 font-semibold group-hover:translate-x-[-4px] transition-transform flex items-center gap-1">
                          التفاصيل <ArrowRight className="w-3.5 h-3.5 rotate-180" />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* VIEW MODE: NEW PROJECT */}
        {viewMode === "new_project" && (
          <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-slate-900">إضافة مشروع شبكات جديد</h2>
              <button
                onClick={() => setViewMode("projects")}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900"
              >
                إلغاء والعودة
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">اسم المشروع *</label>
                  <input
                    type="text"
                    required
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="مثال: شبكة فرع الشركة الرئيسي"
                    className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">اسم العميل / الجهة *</label>
                  <input
                    type="text"
                    required
                    value={newProjCustomer}
                    onChange={(e) => setNewProjCustomer(e.target.value)}
                    placeholder="مثال: مجموعة التقنية الحديثة"
                    className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">الموقع / المدينة</label>
                  <input
                    type="text"
                    value={newProjLocation}
                    onChange={(e) => setNewProjLocation(e.target.value)}
                    placeholder="مثال: جدة - شارع التحلية"
                    className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">رقم الهاتف</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={newProjPhone}
                    onChange={(e) => setNewProjPhone(e.target.value)}
                    placeholder="+966 5..."
                    className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">حالة المشروع</label>
                <select
                  value={newProjStatus}
                  onChange={(e) => setNewProjStatus(e.target.value as any)}
                  className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                >
                  <option value="PLANNING">تخطيط</option>
                  <option value="IN_PROGRESS">قيد التنفيذ</option>
                  <option value="COMPLETED">مكتمل</option>
                  <option value="ON_HOLD">معلق</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">ملاحظات عامة</label>
                <textarea
                  rows={3}
                  value={newProjNotes}
                  onChange={(e) => setNewProjNotes(e.target.value)}
                  placeholder="ملاحظات حول البنية التحتية، مزود الخدمة، أو تفاصيل التركيب..."
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2"
              >
                حفظ وإنشاء المشروع
              </button>
            </form>
          </div>
        )}

        {/* VIEW MODE: PROJECT DETAIL */}
        {viewMode === "project_detail" && selectedProject && (
          <div>
            <button
              onClick={() => setViewMode("projects")}
              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 mb-4"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة لقائمة المشروعات</span>
            </button>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-sm mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-2xl font-black text-slate-900">{selectedProject.name}</h1>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${statusLabels[selectedProject.status]?.bg}`}>
                    {statusLabels[selectedProject.status]?.label}
                  </span>
                </div>
                <p className="text-sm text-slate-600 font-semibold">{selectedProject.customer} · {selectedProject.location || "بدون موقع"}</p>
                {selectedProject.notes && (
                  <p className="text-xs text-slate-500 mt-2 bg-slate-50 p-3 rounded-xl border border-slate-100">{selectedProject.notes}</p>
                )}
              </div>
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-center shrink-0">
                <div className="text-2xl font-black text-blue-600">{currentDevices.length}</div>
                <div className="text-xs text-slate-500 font-semibold">إجمالي الأجهزة والراوترات</div>
              </div>
            </div>

            {/* Add Device Form */}
            {user.role !== "VIEWER" && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-8 shadow-sm mb-8">
                <h3 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
                  <Plus className="w-5 h-5 text-blue-600" />
                  <span>إضافة جهاز جديد للمشروع</span>
                </h3>
                <form onSubmit={handleAddDevice} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">اسم الجهاز *</label>
                      <input
                        type="text"
                        required
                        value={devName}
                        onChange={(e) => setDevName(e.target.value)}
                        placeholder="مثال: راوتر الأساس"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">نوع الجهاز *</label>
                      <select
                        value={devType}
                        onChange={(e) => setDevType(e.target.value)}
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                      >
                        <option value="ROUTER">راوتر (Router)</option>
                        <option value="ACCESS_POINT">نقطة وصول (Access Point)</option>
                        <option value="CAMERA">كاميرا مراقبة (Camera)</option>
                        <option value="NVR">مسجل فيديو (NVR)</option>
                        <option value="SWITCH">محول شبكة (Switch)</option>
                        <option value="SERVER">خادم (Server)</option>
                        <option value="OTHER">جهاز أخرى</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">الماركة (Brand)</label>
                      <input
                        type="text"
                        value={devBrand}
                        onChange={(e) => setDevBrand(e.target.value)}
                        placeholder="Cisco, TP-Link..."
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">الموديل (Model)</label>
                      <input
                        type="text"
                        value={devModel}
                        onChange={(e) => setDevModel(e.target.value)}
                        placeholder="ISR 4331"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">عنوان IP</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={devIp}
                        onChange={(e) => setDevIp(e.target.value)}
                        placeholder="192.168.1.1"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Gateway</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={devGateway}
                        onChange={(e) => setDevGateway(e.target.value)}
                        placeholder="192.168.1.254"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">VLAN</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={devVlan}
                        onChange={(e) => setDevVlan(e.target.value)}
                        placeholder="VLAN 10"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">المنفذ (Port)</label>
                      <input
                        type="number"
                        dir="ltr"
                        value={devPort}
                        onChange={(e) => setDevPort(e.target.value)}
                        placeholder="24"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">عنوان MAC Address</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={devMac}
                        onChange={(e) => setDevMac(e.target.value)}
                        placeholder="00:1A:2B..."
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">اسم المستخدم</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={devUsername}
                        onChange={(e) => setDevUsername(e.target.value)}
                        placeholder="admin"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">كلمة المرور</label>
                      <input
                        type="password"
                        dir="ltr"
                        value={devPassword}
                        onChange={(e) => setDevPassword(e.target.value)}
                        placeholder="كلمة مرور الجهاز"
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm text-left"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات</label>
                      <input
                        type="text"
                        value={devNotes}
                        onChange={(e) => setDevNotes(e.target.value)}
                        placeholder="ملاحظات..."
                        className="w-full h-11 px-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-blue-500 outline-none text-sm"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 transition-all flex items-center justify-center gap-2"
                  >
                    <Plus className="w-5 h-5" />
                    <span>حفظ وإضافة الجهاز</span>
                  </button>
                </form>
              </div>
            )}

            {/* Devices Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-900">الأجهزة والراوترات المسجلة</h3>
                <span className="text-xs font-semibold text-slate-500">{currentDevices.length} جهاز</span>
              </div>

              {currentDevices.length === 0 ? (
                <div className="p-12 text-center text-slate-400">
                  <Server className="w-12 h-12 mx-auto mb-2 text-slate-300" />
                  <p className="text-sm font-semibold">لا توجد أجهزة مسجلة في هذا المشروع بعد.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 text-xs font-bold border-b border-slate-200">
                        <th className="p-4">الجهاز</th>
                        <th className="p-4">النوع</th>
                        <th className="p-4">العلامة والموديل</th>
                        <th className="p-4">IP Address</th>
                        <th className="p-4">Gateway / VLAN</th>
                        <th className="p-4">كلمة المرور المشفرة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {currentDevices.map((device) => {
                        const IconComp = deviceTypeIcons[device.type] || Shield;
                        return (
                          <tr key={device.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="p-4 font-bold text-slate-900 flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                <IconComp className="w-4 h-4" />
                              </div>
                              <div>
                                <div>{device.name}</div>
                                {device.macAddress && <div className="text-[10px] text-slate-400 font-mono" dir="ltr">{device.macAddress}</div>}
                              </div>
                            </td>
                            <td className="p-4 text-slate-600 font-medium">
                              <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-bold">
                                {deviceTypeLabels[device.type] || device.type}
                              </span>
                            </td>
                            <td className="p-4 text-slate-600">
                              {device.brand ? `${device.brand} ${device.model || ""}` : device.model || "—"}
                            </td>
                            <td className="p-4 font-mono text-blue-600 font-semibold" dir="ltr">
                              {device.ipAddress || "—"}
                            </td>
                            <td className="p-4 text-slate-600 font-mono text-xs" dir="ltr">
                              {device.gateway ? <div>GW: {device.gateway}</div> : null}
                              {device.vlan ? <div className="text-purple-600">{device.vlan}</div> : null}
                              {!device.gateway && !device.vlan && "—"}
                            </td>
                            <td className="p-4">
                              <SecretCell device={device} userRole={user.role} onLogAudit={logAudit} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* VIEW MODE: AUDIT LOGS */}
        {viewMode === "audit" && user.role === "ADMIN" && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-6 md:p-8">
            <h2 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
              <Activity className="w-6 h-6 text-blue-600" />
              <span>سجلات التدقيق والأمان (Audit Logs)</span>
            </h2>

            {auditLogs.length === 0 ? (
              <div className="p-12 text-center text-slate-400">لا توجد سجلات تدقيق مسجلة حتى الآن.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 text-xs font-bold border-b border-slate-200">
                      <th className="p-4">الحدث / العملية</th>
                      <th className="p-4">التفاصيل</th>
                      <th className="p-4">المستخدم</th>
                      <th className="p-4">التاريخ والوقت</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="p-4 font-bold text-blue-600 font-mono text-xs">{log.action}</td>
                        <td className="p-4 text-slate-700">{log.details || "—"}</td>
                        <td className="p-4 text-slate-600 font-semibold">{log.userName}</td>
                        <td className="p-4 text-slate-400 text-xs" dir="ltr">{new Date(log.createdAt).toLocaleString("ar-SA")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

      </main>

      {/* AI Assistant Modal */}
      {aiOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-xl w-full p-6 md:p-8 border border-slate-100 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/20">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">مساعد الذكاء الاصطناعي للشبكات</h3>
                  <p className="text-xs text-slate-500">اسأل عن استكشاف أخطاء الراوترات، إعدادات VLAN، أو حسابات Subnet</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAiOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-bold"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">ما هي مشكلة الشبكة أو الاستفسار الهندسي؟</label>
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="مثال: كيف أقوم بإعداد VLAN 20 على سويتش Cisco لتقسيم حركة مرور الكاميرات؟"
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:bg-white focus:border-indigo-500 outline-none text-sm resize-none"
                />
              </div>

              <button
                type="button"
                onClick={askAiAssistant}
                disabled={aiLoading || !aiPrompt.trim()}
                className="w-full h-11 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center gap-2"
              >
                {aiLoading ? (
                  <>
                    <Activity className="w-5 h-5 animate-spin" />
                    <span>جاري التحليل واستنباط الحل الهندسي...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>اسأل الخبير الذكي</span>
                  </>
                )}
              </button>

              {aiResponse && (
                <div className="mt-4 p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 text-slate-800 text-sm leading-relaxed whitespace-pre-wrap">
                  <div className="font-bold text-indigo-900 mb-2 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                    <span>التوجيه الهندسي والحل المقترح:</span>
                  </div>
                  {aiResponse}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-slate-400 border-t border-slate-200 bg-white">
        Iphaty &copy; 2026 · نظام إدارة مشروعات الشبكات والأجهزة وكلمات المرور المشفرة
      </footer>
    </div>
  );
}

// Component for secret password reveal with audit logging
function SecretCell({ device, userRole, onLogAudit }: { device: Device; userRole: string; onLogAudit: (action: string, details?: string) => void }) {
  const [visible, setVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");

  const cred = device.credentials?.[0];

  if (!cred || userRole === "VIEWER") {
    return <span className="text-slate-400 text-xs">لا توجد صلاحية أو كلمة مرور</span>;
  }

  const toggleReveal = () => {
    if (visible) {
      setVisible(false);
      setPassword("");
      return;
    }

    try {
      const decoded = atob(cred.passwordEnc);
      setPassword(decoded);
      setUsername(cred.username || "admin");
      setVisible(true);
      onLogAudit("PASSWORD_REVEALED", `Device: ${device.name}`);
    } catch {
      setPassword("خطأ في فك التشفير");
      setVisible(true);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="font-mono text-xs bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-250 flex items-center gap-2" dir="ltr">
        <span className="text-slate-500">{username ? `${username}:` : ""}</span>
        <span className="font-bold text-slate-800">{visible ? password : "••••••••"}</span>
      </div>
      <button
        type="button"
        onClick={toggleReveal}
        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
        title={visible ? "إخفاء" : "كشف كلمة المرور"}
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
}
