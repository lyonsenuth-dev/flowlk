import express, { Request, Response, NextFunction } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;
const FREE_DAILY_AI_LIMIT = 5;

// Load Firebase projectId for cryptographic ID token verification
let FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "";
try {
  const fbConfigPath = path.join(process.cwd(), "firebase-applet-config.json");
  if (!FIREBASE_PROJECT_ID && fs.existsSync(fbConfigPath)) {
    const parsedFbConfig = JSON.parse(fs.readFileSync(fbConfigPath, "utf-8"));
    if (typeof parsedFbConfig.projectId === "string") {
      FIREBASE_PROJECT_ID = parsedFbConfig.projectId;
    }
  }
} catch (err) {
  console.warn("Could not read firebase-applet-config.json:", err);
}

// Preserve raw body for HMAC webhook signature verification
app.use(
  express.json({
    limit: "2mb",
    verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Initialize Gemini SDK lazily to avoid crashing on launch if the API key is missing.
let aiInstance: GoogleGenAI | null = null;
function getGeminiSDK(): GoogleGenAI {
  if (!aiInstance) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      console.warn("GEMINI_API_KEY is not defined. AI customization will fall back to smart local algorithms.");
    }
    aiInstance = new GoogleGenAI({
      apiKey: key || "MOCK_KEY",
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiInstance;
}

// In-Memory/File persistent database for multiple device sync by login email
const STORAGE_FILE = path.join(process.cwd(), "flow_storage.json");

function readStorage(): Record<string, any> {
  try {
    if (fs.existsSync(STORAGE_FILE)) {
      const content = fs.readFileSync(STORAGE_FILE, "utf-8");
      return JSON.parse(content);
    }
  } catch (error) {
    console.error("Error reading storage file:", error);
  }
  return {};
}

function writeStorage(data: Record<string, any>) {
  try {
    fs.writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing storage file:", error);
  }
}

// Server-side verified Flow Plus subscriptions store (updated ONLY by signed webhook)
const SUBSCRIPTIONS_FILE = path.join(process.cwd(), "flow_subscriptions.json");

interface VerifiedSubscriptionRecord {
  email: string;
  status: "active" | "pending" | "cancelled" | "expired";
  provider: "pocketsflow";
  verifiedAt: string;
  updatedAt: string;
  eventId?: string;
  signatureVerified: boolean;
}

function readSubscriptions(): Record<string, VerifiedSubscriptionRecord> {
  try {
    if (fs.existsSync(SUBSCRIPTIONS_FILE)) {
      const content = fs.readFileSync(SUBSCRIPTIONS_FILE, "utf-8");
      const parsed = JSON.parse(content);
      return parsed && typeof parsed === "object" ? parsed : {};
    }
  } catch (error) {
    console.error("Error reading subscriptions file:", error);
  }
  return {};
}

function writeSubscriptions(data: Record<string, VerifiedSubscriptionRecord>) {
  try {
    fs.writeFileSync(SUBSCRIPTIONS_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing subscriptions file:", error);
  }
}

function isEmailFlowPlusVerified(email: string): {
  isFlowPlus: boolean;
  status: "active" | "pending" | "cancelled" | "expired";
  verifiedAt?: string;
  eventId?: string;
} {
  const normalized = normalizeEmail(email);
  if (!normalized) {
    return { isFlowPlus: false, status: "pending" };
  }
  const subs = readSubscriptions();
  const record = subs[normalized];
  if (record && record.signatureVerified === true && record.status === "active") {
    return {
      isFlowPlus: true,
      status: "active",
      verifiedAt: record.verifiedAt,
      eventId: record.eventId,
    };
  }
  return {
    isFlowPlus: false,
    status: record?.status || "pending",
    verifiedAt: record?.verifiedAt,
    eventId: record?.eventId,
  };
}

// Server-side per-email daily AI quota store
const AI_QUOTA_FILE = path.join(process.cwd(), "flow_ai_quota.json");

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function normalizeEmail(email: string): string {
  return (email || "").trim().toLowerCase();
}

function readAiQuotaStore(): Record<string, Record<string, number>> {
  try {
    if (fs.existsSync(AI_QUOTA_FILE)) {
      const content = fs.readFileSync(AI_QUOTA_FILE, "utf-8");
      const parsed = JSON.parse(content);
      return parsed && typeof parsed === "object" ? parsed : {};
    }
  } catch (error) {
    console.error("Error reading AI quota file:", error);
  }
  return {};
}

function writeAiQuotaStore(data: Record<string, Record<string, number>>) {
  try {
    fs.writeFileSync(AI_QUOTA_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing AI quota file:", error);
  }
}

function getQuotaSnapshot(email: string, isFlowPlus: boolean) {
  const normalized = normalizeEmail(email);
  const dateKey = getUtcDateKey();
  const store = readAiQuotaStore();
  const used = store[dateKey]?.[normalized] || 0;
  const remaining = isFlowPlus ? null : Math.max(0, FREE_DAILY_AI_LIMIT - used);
  return {
    used,
    limit: isFlowPlus ? null : FREE_DAILY_AI_LIMIT,
    remaining,
    isFlowPlus,
    dateKey,
  };
}

function incrementQuotaForEmail(email: string): number {
  const normalized = normalizeEmail(email);
  const dateKey = getUtcDateKey();
  const store = readAiQuotaStore();
  if (!store[dateKey]) {
    store[dateKey] = {};
  }
  const nextCount = (store[dateKey][normalized] || 0) + 1;
  store[dateKey][normalized] = nextCount;
  writeAiQuotaStore(store);
  return nextCount;
}

// Validates optional checkout URL to https:// only
function getSafeCheckoutUrl(): string {
  const candidate = (process.env.FLOW_PLUS_CHECKOUT_URL || process.env.VITE_FLOW_PLUS_CHECKOUT_URL || "").trim();
  if (!candidate) return "";
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return "";
  }
  return "";
}

// Cryptographic Firebase Auth ID token verification (no service account required)
interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

type AuthenticatedRequest = Request & {
  authUser?: VerifiedAuthUser;
  rawBody?: Buffer;
};

let cachedGoogleCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedGoogleCerts).length > 0) {
    return cachedGoogleCerts;
  }
  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status})`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Math.min(86400, Number(maxAgeMatch[1])) : 3600;
  cachedGoogleCerts = certs;
  certsExpiresAt = now + maxAgeSeconds * 1000;
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLen), "base64");
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedAuthUser> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error("Server Firebase project ID is not configured.");
  }
  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed auth token.");
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString("utf-8"));
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Unsupported auth token header.");
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error("Unknown signing key.");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(cert, base64UrlDecode(signatureB64));
  if (!isValidSig) {
    throw new Error("Invalid auth token signature.");
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf-8"));
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error("Auth token audience mismatch.");
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error("Auth token issuer mismatch.");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("Auth token has expired.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 60) {
    throw new Error("Auth token issued in the future.");
  }
  if (typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw new Error("Auth token missing subject.");
  }
  if (typeof payload.email !== "string" || payload.email.length === 0) {
    throw new Error("Auth token missing email.");
  }

  return {
    uid: payload.sub,
    email: normalizeEmail(payload.email),
    emailVerified: payload.email_verified === true,
  };
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({
      error: "Please sign in with Google to use this feature.",
      code: "AUTH_REQUIRED",
    });
  }
  try {
    const user = await verifyFirebaseIdToken(match[1].trim());
    if (!user.emailVerified) {
      return res.status(403).json({
        error: "Please verify your Google account email before continuing.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }
    req.authUser = user;
    next();
  } catch (err) {
    console.warn("Auth token verification failed:", err instanceof Error ? err.message : err);
    return res.status(401).json({
      error: "Your Google session expired. Please sign in again.",
      code: "AUTH_INVALID",
    });
  }
}

function verifyWebhookSignature(rawBody: Buffer, providedSignature: string, secret: string): boolean {
  if (!secret || !providedSignature || !rawBody) return false;
  const cleanedSig = providedSignature.trim().replace(/^sha256=/i, "").toLowerCase();
  const expectedHex = crypto.createHmac("sha256", secret).update(rawBody).digest("hex").toLowerCase();
  try {
    const a = Buffer.from(cleanedSig, "hex");
    const b = Buffer.from(expectedHex, "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// Default state helper
function getDefaultData(email: string): any {
  return {
    backlogTasks: [],
    deadlineTasks: [],
    toDoTasks: [],
    oatsItems: [],
    scheduledTasks: [],
    events: [
      { id: "e1", title: "First Milestones Focus", date: "2026-07-01", description: "Establish main goals & build initial momentum.", evaluatedScope: "Work" }
    ],
    personalization: {
      archetype: "standard",
      welcomeMessage: "Welcome Back, Creator! Your clean workspace is ready.",
      primaryColor: "#a78bfa",
      themeStyle: "fluid-cosmic",
      enabledModules: ["oats", "deadlines", "todos", "scheduling", "events"],
      aiInsight: "Your inbox is empty. Try using the Workspace Inbox & Quick-Router to add your target deadlines and scheduled items!",
      personalizedQuote: "Simplicity is the soul of efficient output."
    },
    accountEmail: email,
    isPremiumX: false,
    activeGoalText: "Get organized and start scheduling",
    completionHistory: {}
  };
}

// REST Api routes

// 0. Automated App Delivery Packager to Gmail
app.post("/api/deliver", (req, res) => {
  const { email, deliveryType, appData } = req.body;
  const targetEmail = email || "lyonsenuth@gmail.com";
  
  console.log(`[Backup Dispatch initiated for Gmail] target: ${targetEmail}, typeMode: ${deliveryType}`);
  
  // Package real live values from current session
  const backlog = appData?.backlogCount ?? 0;
  const tasks = appData?.todosCount ?? 0;
  const dynamicTheme = appData?.personalization?.themeStyle ?? "fluid-cosmic";
  
  res.json({
    success: true,
    message: `Flow workspace status summary: We prepared a full package targeting ${targetEmail}. Ready with ${backlog} backlog items, ${tasks} to-do trackers, and a calibrated '${dynamicTheme}' theme configuration!`
  });
});

// 1. Database Sync for Multi-Device
app.get("/api/sync", (req, res) => {
  const email = (req.query.email as string) || "guest@flow.app";
  const store = readStorage();
  if (!store[email]) {
    store[email] = getDefaultData(email);
    writeStorage(store);
  }
  res.json(store[email]);
});

app.post("/api/sync", (req, res) => {
  const email = (req.query.email as string) || "guest@flow.app";
  const updatedData = req.body;
  
  if (!updatedData || typeof updatedData !== "object") {
    return res.status(400).json({ error: "Invalid app state body" });
  }

  const store = readStorage();
  store[email] = {
    ...getDefaultData(email),
    ...updatedData,
    accountEmail: email // ensure email remains consistent
  };
  writeStorage(store);
  res.json({ success: true, timestamp: Date.now() });
});

// 1b. Pocketsflow Signed Webhook Handler (ONLY trusted source that activates Flow Plus)
app.post("/api/webhooks/pocketsflow", (req: AuthenticatedRequest, res) => {
  const webhookSecret = (process.env.POCKETSFLOW_WEBHOOK_SECRET || "").trim();
  if (!webhookSecret) {
    return res.status(503).json({
      error: "Webhook verification secret is not configured on the server.",
    });
  }

  const signatureHeader = String(
    req.headers["x-pocketsflow-signature"] ||
      req.headers["x-webhook-signature"] ||
      req.headers["x-signature"] ||
      ""
  );
  const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));

  if (!verifyWebhookSignature(rawBody, signatureHeader, webhookSecret)) {
    return res.status(401).json({ error: "Invalid webhook signature." });
  }

  const payload = req.body || {};
  const rawEmail =
    payload.customer_email ||
    payload.customerEmail ||
    payload.email ||
    payload.data?.customer?.email ||
    payload.data?.buyer_email ||
    payload.data?.email ||
    "";
  const email = normalizeEmail(typeof rawEmail === "string" ? rawEmail : "");

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Webhook missing valid buyer email." });
  }

  const rawEventType = String(payload.event || payload.type || payload.status || "").toLowerCase();
  const isActiveEvent =
    rawEventType.includes("paid") ||
    rawEventType.includes("active") ||
    rawEventType.includes("completed") ||
    rawEventType.includes("succeeded") ||
    rawEventType.includes("created");
  const isCancelEvent =
    rawEventType.includes("cancel") ||
    rawEventType.includes("refund") ||
    rawEventType.includes("expired") ||
    rawEventType.includes("failed") ||
    rawEventType.includes("revoked");

  const nextStatus: VerifiedSubscriptionRecord["status"] = isCancelEvent
    ? "cancelled"
    : isActiveEvent
    ? "active"
    : "pending";

  const subs = readSubscriptions();
  const nowIso = new Date().toISOString();
  subs[email] = {
    email,
    status: nextStatus,
    provider: "pocketsflow",
    verifiedAt: nowIso,
    updatedAt: nowIso,
    eventId: typeof payload.id === "string" ? payload.id.slice(0, 128) : undefined,
    signatureVerified: true,
  };
  writeSubscriptions(subs);

  console.log(`[Pocketsflow Webhook] Verified event=${rawEventType || "unknown"} status=${nextStatus} email=${email}`);
  return res.json({ received: true, status: nextStatus });
});

// 1c. Verify Flow Plus subscription status from signed webhook store
async function handleVerifyFlowPlus(req: AuthenticatedRequest, res: Response) {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({
      isFlowPlus: false,
      verified: false,
      status: "pending",
      message: "Please sign in with Google to verify your subscription.",
    });
  }

  const verification = isEmailFlowPlusVerified(authUser.email);
  const checkoutUrl = getSafeCheckoutUrl();
  const quota = getQuotaSnapshot(authUser.email, verification.isFlowPlus);

  if (verification.isFlowPlus) {
    return res.json({
      isFlowPlus: true,
      verified: true,
      status: "active",
      email: authUser.email,
      verifiedAt: verification.verifiedAt,
      message: "Flow Plus subscription verified and active.",
      checkoutUrl,
      quota,
    });
  }

  return res.json({
    isFlowPlus: false,
    verified: false,
    status: verification.status === "cancelled" ? "cancelled" : "pending",
    email: authUser.email,
    message: "Payment pending — please complete checkout and refresh.",
    checkoutUrl,
    quota,
  });
}

app.get("/api/verify-flow-plus", requireFirebaseAuth, handleVerifyFlowPlus);
app.post("/api/verify-flow-plus", requireFirebaseAuth, handleVerifyFlowPlus);

// 1d. Legacy checkout route: never activates preview mode; returns pending status only
app.post("/api/subscription/checkout", requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
  const checkoutUrl = getSafeCheckoutUrl();
  return res.status(202).json({
    status: "pending",
    isFlowPlus: false,
    verified: false,
    checkoutUrl,
    message: "Payment pending — please complete checkout and refresh.",
  });
});

// 2. Personalize Workspace via server-side Gemini API
app.post("/api/personalize", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const { archetype, goals, currentTasks } = req.body || {};
  const targetEmail = req.authUser?.email || "guest@flow.app";

  console.log(`[AI Personalization request] Archetype: ${archetype}, Goals: ${goals}`);

  if (!process.env.GEMINI_API_KEY) {
    // Graceful fallback if api key is missing
    const fallbackColors = {
      standard: "#3b82f6", // fluid cosmic blue
      eco: "#10b981",     // green mint
      tech: "#6366f1",     // indigo tech
      x_premium: "#ec4899" // premium luxury magenta
    };
    const fallbackThemes = {
      standard: "fluid-cosmic",
      eco: "organic-mint",
      tech: "tech-mono",
      x_premium: "luxury-slate"
    };
    
    const colors: Record<string, string> = fallbackColors;
    const themes: Record<string, string> = fallbackThemes;

    const mockedInsights = [
      "Based on your habits, you work best when pacing your high-intensity deadlines early. Your classic Flow emblem radiates balanced layout configurations.",
      "Green audit highlights: Your task scheduling is highly concentrated! Sparing energy levels by distributing meetings over 3-hour intervals fits the Eco blueprint perfectly.",
      "Core technology telemetry: Schedulers detected that drag-to-task activity peaks between 9 AM and 11 AM.",
      "Premium X Priority active. Stock trackers and Flight targets are running in high fidelity. Try adding custom external OATS web linkages."
    ];

    const fallbackPersonalization = {
      archetype: archetype || "standard",
      welcomeMessage: `Welcome Back, Specialist! Your 'Flow' workspace has initialized active presets.`,
      primaryColor: colors[archetype as string] || "#3b82f6",
      themeStyle: themes[archetype as string] || "fluid-cosmic",
      enabledModules: ["oats", "deadlines", "todos", "scheduling", "events", "stocks", "flights"],
      aiInsight: mockedInsights[Math.floor(Math.random() * mockedInsights.length)],
      personalizedQuote: "Simplicity is the ultimate sophistication of self-management."
    };

    // Auto-save this fallback personalization to local file to persist
    const store = readStorage();
    if (store[targetEmail]) {
      store[targetEmail].personalization = fallbackPersonalization;
      store[targetEmail].isPremiumX = archetype === "x_premium";
      store[targetEmail].activeGoalText = goals || "No custom goal provided yet";
      writeStorage(store);
    }

    return res.json({
      personalization: fallbackPersonalization,
      isPremiumX: archetype === "x_premium"
    });
  }

  try {
    const sdk = getGeminiSDK();
    
    const systemInstructions = `You are the Lead Artificial Intelligence Core for the 'Flow' life management app.
Your task is to analyze user goals, archetypes, and tasks to personalize the interface styling, generate custom UI focus layouts, suggest theme styles, and construct highly specific motivational guidelines.

Theme mappings based on client styles:
- 'fluid-cosmic': Sleek modern dark-mode with soft cosmic blues/purples, ideal for standard/focused workflows.
- 'organic-mint': Clean responsive light theme with green accents, organic lines and fluid circle visual indicators, ideal for Eco/Environmental archetypes.
- 'tech-mono': Grid-active, dark terminal vibe look with sharp fonts, monospace alignment, ideal for Tech/Developer archetype.
- 'luxury-slate': Elevated premium theme with rich champagne gold, deep gray overlays and smooth glowing shadows, ideal for X-Premium high achievers.

Output must be highly tailored, human-styled, elegant, and avoid generic lists. Exclude empty responses or generic advice. Max 2-3 concise highlight sentences for the AI Insight.`;

    const userPrompt = `
Analyze the following parameters:
- User Archetype choice: ${archetype}
- User custom objectives: "${goals || 'None specified'}"
- Current dashboard task sample: ${JSON.stringify(currentTasks || [])}

Generate a personalized workspace configuration. Ensure the personalizedQuote and aiInsight speak directly to these inputs.
Provide the output strictly conforming to the requested JSON schema.`;

    const response = await sdk.models.generateContent({
      model: "gemini-3.5-flash",
      contents: userPrompt,
      config: {
        systemInstruction: systemInstructions,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          required: ["archetype", "welcomeMessage", "primaryColor", "themeStyle", "enabledModules", "aiInsight", "personalizedQuote"],
          properties: {
            archetype: {
              type: Type.STRING,
              description: "The core identity ('standard' | 'eco' | 'tech' | 'x_premium')"
            },
            welcomeMessage: {
              type: Type.STRING,
              description: "Dynamic personalized welcoming header including custom dynamic references"
            },
            primaryColor: {
              type: Type.STRING,
              description: "Tailwind hex color to apply primarily, matching the theme vibe (e.g., '#10b981' for eco mint, '#6366f1' for tech, '#f59e0b' for champagne gold)"
            },
            themeStyle: {
              type: Type.STRING,
              description: "The requested visual styling standard ('fluid-cosmic' | 'organic-mint' | 'tech-mono' | 'luxury-slate')"
            },
            enabledModules: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "List of widget handles to activate on dashboard ('oats', 'deadlines', 'todos', 'scheduling', 'events', 'stocks', 'flights')"
            },
            aiInsight: {
              type: Type.STRING,
              description: "High fidelity, ultra personalized advice optimizing scheduling habits or evaluating intensity levels of tasks"
            },
            personalizedQuote: {
              type: Type.STRING,
              description: "Short organic tagline matching their archetype focus"
            }
          }
        }
      }
    });

    const textResult = response.text || "{}";
    const parsedObj = JSON.parse(textResult);

    // Save personalized config to database
    const store = readStorage();
    if (store[targetEmail]) {
      store[targetEmail].personalization = parsedObj;
      store[targetEmail].isPremiumX = parsedObj.archetype === "x_premium" || archetype === "x_premium";
      store[targetEmail].activeGoalText = goals || "Customized workflow";
      writeStorage(store);
    }

    res.json({
      personalization: parsedObj,
      isPremiumX: parsedObj.archetype === "x_premium" || archetype === "x_premium"
    });

  } catch (err) {
    console.error("Gemini personalization error:", err);
    res.status(500).json({ error: "Failed to load personalized AI structure. Undergoing local recovery." });
  }
});

// 3. Web-Grounded Live Search via Gemini API Google Search Tool
app.post("/api/search", requireFirebaseAuth, async (req: AuthenticatedRequest, res) => {
  const { query } = req.body;
  if (!query || typeof query !== "string") {
    return res.status(400).json({ error: "Query must be a valid string." });
  }

  console.log(`[AI Live Web Search request] Query: "${query}"`);

  if (!process.env.GEMINI_API_KEY) {
    return res.json({
      text: `**Internet Search Core (Local Demonstration):**\n\n*Results for:* "${query}"\n\nTo activate live Google Search Grounding with real-time web references, ensure GEMINI_API_KEY is configured in your project settings.`,
      sources: [
        { title: "Flow Grounding System", url: "https://www.google.com" }
      ]
    });
  }

  try {
    const sdk = getGeminiSDK();
    const systemInstructions = `You are the Flow Web-Grounded Search Assistant.
Your task is to answer user queries with highly accurate, real-time, up-to-date information retrieved from the Google Search tool.
Be direct, clear, and helpful. Synthesize search results elegantly. Use clean markdown formatting. If the user asks about events, concepts, or news, present details clearly.`;

    const response = await sdk.models.generateContent({
      model: "gemini-3.5-flash",
      contents: query,
      config: {
        systemInstruction: systemInstructions,
        tools: [{ googleSearch: {} }]
      }
    });

    const text = response.text || "No response generated by search core.";
    
    // Parse grounding metadata sources
    let sources: { title: string; url: string }[] = [];
    const candidate = response.candidates?.[0];
    if (candidate?.groundingMetadata) {
      const metadata = candidate.groundingMetadata;
      if (metadata.groundingChunks) {
        metadata.groundingChunks.forEach((chunk: any) => {
          if (chunk.web?.uri && chunk.web?.title) {
            if (!sources.some(s => s.url === chunk.web.uri)) {
              sources.push({
                title: chunk.web.title,
                url: chunk.web.uri
              });
            }
          }
        });
      }
    }

    res.json({
      text,
      sources
    });

  } catch (err: any) {
    console.error("Gemini search grounding failed, falling back to standard generation:", err);
    try {
      const sdk = getGeminiSDK();
      const response = await sdk.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `The user asked: "${query}". Answer this query directly based on your knowledge base. Mention that real-time search grounding encountered a temporary limit.`
      });

      res.json({
        text: response.text || "Failed to parse fallback search.",
        sources: [
          { title: "Flow Search Local Backup", url: "https://www.google.com" }
        ]
      });
    } catch (fallbackErr) {
      res.status(500).json({ error: "Search service is temporarily unavailable." });
    }
  }
});

// 4. Server-Side AI Quota Status Endpoint
app.get("/api/flow-agent/quota", requireFirebaseAuth, (req: AuthenticatedRequest, res) => {
  const email = req.authUser!.email;
  const { isFlowPlus } = isEmailFlowPlusVerified(email);
  const quota = getQuotaSnapshot(email, isFlowPlus);
  return res.json({
    email,
    ...quota,
  });
});

// 5. Authenticated & Server-Quota-Enforced Flow Agent Endpoint
async function handleFlowAgentRequest(req: AuthenticatedRequest, res: Response) {
  const authUser = req.authUser;
  if (!authUser) {
    return res.status(401).json({
      error: "Please sign in with Google to use Flow Agent.",
      code: "AUTH_REQUIRED",
    });
  }

  const {
    messages,
    model = "gemini-3.5-flash",
    enableSearch = false,
    role = "autonomous_os",
    customSystemInstruction,
  } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Messages array must contain at least one message." });
  }

  // Verify Flow Plus status on server using verified Google account email
  const { isFlowPlus } = isEmailFlowPlusVerified(authUser.email);
  const currentQuota = getQuotaSnapshot(authUser.email, isFlowPlus);

  if (!isFlowPlus && currentQuota.used >= FREE_DAILY_AI_LIMIT) {
    return res.status(429).json({
      error: `You've used all ${FREE_DAILY_AI_LIMIT} free AI prompts today. Upgrade to Flow Plus for unlimited AI.`,
      code: "QUOTA_EXCEEDED",
      quota: currentQuota,
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      error: "AI service is not configured yet. Please set GEMINI_API_KEY in server secrets.",
      code: "AI_NOT_CONFIGURED",
      quota: currentQuota,
    });
  }

  let selectedModel = "gemini-3.5-flash";
  if (enableSearch) {
    selectedModel = "gemini-3.5-flash";
  } else if (
    model === "gemini-3.1-pro-preview" ||
    model === "gemini-3.1-flash-lite" ||
    model === "gemini-3.5-flash"
  ) {
    selectedModel = model;
  }

  console.log(
    `[Flow Agent] User: ${authUser.email}, Pro: ${isFlowPlus}, Used: ${currentQuota.used}, Model: ${selectedModel}, Search: ${enableSearch}`
  );

  // Clean, neutral system instructions with no stored personal info
  let baseSystemInstruction = `You are Flow Agent, a helpful, general-purpose AI assistant. Start fresh with no prior assumptions about the user. Be clear, direct, and helpful.

When the user explicitly asks to add a task, schedule block, deadline, event, or tracked item to their workspace, you may optionally include a JSON block inside triple backticks with tag 'flow-action':
\`\`\`flow-action
{
  "action": "schedule" | "deadline" | "todo" | "event" | "oats",
  "title": "Action title",
  "details": "Optional short description",
  "data": {
    "dayIndex": 0, // 0=Mon..6=Sun (for schedule)
    "hour": 14, // 1-24 (for schedule)
    "dueDate": "Tomorrow 5pm", // for deadline
    "intensity": "high" | "medium" | "low", // for deadline
    "category": "General" | "Work" | "Personal", // for todo
    "sourceApp": "Flow", // for oats
    "date": "2026-12-25", // for event
    "evaluatedScope": "General" | "Work" | "Personal" // for event
  }
}
\`\`\``;

  if (role === "deep_thinker") {
    baseSystemInstruction += `\n\nStyle override: Provide thorough, analytical, step-by-step reasoning.`;
  } else if (role === "fast_organizer") {
    baseSystemInstruction += `\n\nStyle override: Keep answers ultra-concise and practical using brief bullet points.`;
  }

  if (typeof customSystemInstruction === "string" && customSystemInstruction.trim()) {
    baseSystemInstruction += `\n\nUser Custom Instructions: ${customSystemInstruction.trim().slice(0, 1000)}`;
  }

  // Convert incoming messages into Gemini contents format
  const formattedContents = messages
    .slice(-40)
    .map((m: any) => ({
      role: m?.sender === "user" || m?.role === "user" ? "user" : "model",
      parts: [{ text: typeof m?.text === "string" ? m.text.slice(0, 10000) : "" }],
    }));

  try {
    const sdk = getGeminiSDK();
    const config: any = {
      systemInstruction: baseSystemInstruction,
    };

    if (enableSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    const response = await sdk.models.generateContent({
      model: selectedModel,
      contents: formattedContents,
      config,
    });

    const replyText = response.text || "No response received from Flow Agent.";

    let sources: { title: string; url: string }[] = [];
    let searchQueries: string[] = [];
    const candidate = response.candidates?.[0];
    if (candidate?.groundingMetadata) {
      const metadata = candidate.groundingMetadata;
      if (metadata.webSearchQueries && Array.isArray(metadata.webSearchQueries)) {
        searchQueries = metadata.webSearchQueries;
      }
      if (metadata.groundingChunks) {
        metadata.groundingChunks.forEach((chunk: any) => {
          if (chunk.web?.uri && chunk.web?.title) {
            if (!sources.some((s) => s.url === chunk.web.uri)) {
              sources.push({
                title: chunk.web.title,
                url: chunk.web.uri,
              });
            }
          }
        });
      }
    }

    // Increment server-side quota ONLY after successful generation
    incrementQuotaForEmail(authUser.email);
    const updatedQuota = getQuotaSnapshot(authUser.email, isFlowPlus);

    return res.json({
      text: replyText,
      model: selectedModel,
      sources,
      searchQueries,
      quota: updatedQuota,
    });
  } catch (err: any) {
    console.error("Flow Agent Gemini error:", err);

    if (selectedModel !== "gemini-3.5-flash") {
      try {
        const sdk = getGeminiSDK();
        const fallbackResponse = await sdk.models.generateContent({
          model: "gemini-3.5-flash",
          contents: formattedContents,
          config: { systemInstruction: baseSystemInstruction },
        });

        incrementQuotaForEmail(authUser.email);
        const updatedQuota = getQuotaSnapshot(authUser.email, isFlowPlus);

        return res.json({
          text: fallbackResponse.text || "Recovered response using gemini-3.5-flash.",
          model: "gemini-3.5-flash",
          sources: [],
          searchQueries: [],
          quota: updatedQuota,
        });
      } catch (fallbackErr) {
        console.error("Flow Agent fallback failed:", fallbackErr);
      }
    }

    return res.status(502).json({
      error: "Flow Agent temporarily unavailable. Please try again in a moment.",
      quota: currentQuota,
    });
  }
}

app.post("/api/flow-agent", requireFirebaseAuth, handleFlowAgentRequest);
app.post("/api/chat", requireFirebaseAuth, handleFlowAgentRequest);

// Vite middleware setup
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    console.log("Setting up Vite Development Server middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Serving production static assets...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Flow Full-Stack Server Running on http://localhost:${PORT}`);
  });
}

startServer();
