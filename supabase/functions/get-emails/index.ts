// @ts-nocheck
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";

const SENDER_EMAIL = "noreply@civicplus.com";
const EMAIL_CACHE_MS = 5 * 60 * 1000;

// One isolate keeps the parsed announcement list. A new isolate starts cold
// and calls Gmail again. Failures are not cached.
let emailCache: { expiresAt: number; body: string } | null = null;

// Month name → number map for parsing "March 02, 2026"
const MONTH_MAP: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};

/** Exchange refresh token for a fresh access token */
async function getAccessToken(): Promise<string> {
  const required = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_REFRESH_TOKEN"] as const;
  const missing = required.filter((name) => !Deno.env.get(name));
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID");
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");
  const refreshToken = Deno.env.get("GOOGLE_REFRESH_TOKEN");

  if (missing.length > 0 || !clientId || !clientSecret || !refreshToken) {
    throw new Error(`Missing ${missing.join(", ") || "Google credentials"}`);
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    throw new Error(`Token refresh failed with HTTP ${res.status}`);
  }

  const { access_token } = await res.json();
  return access_token;
}

/** Decode a URL-safe base64 string to plain text */
function decodeBase64(encoded: string): string {
  const standard = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padded = standard.padEnd(
    standard.length + ((4 - (standard.length % 4)) % 4),
    "="
  );
  try {
    return atob(padded);
  } catch {
    return "";
  }
}

/** Extract the text/plain body from a Gmail message payload */
function extractRawBody(payload: any): string {
  if (!payload) return "";
  if (payload.body?.data) return decodeBase64(payload.body.data);
  if (payload.parts && Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === "text/plain" && part.body?.data) {
        return decodeBase64(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractRawBody(part);
      if (nested) return nested;
    }
  }
  return "";
}

/**
 * Parse "March 02, 2026" → "2026-03-02"
 */
function parseDateLine(line: string): string | null {
  const trimmed = line.replace(/[\t\r\n]+/g, " ").trim();
  const match = trimmed.match(/^([A-Za-z]+)\s+(\d{1,2}),\s+(\d{4})$/);
  if (!match) return null;
  const [, monthName, day, year] = match;
  const monthIndex = MONTH_MAP[monthName.toLowerCase()];
  if (monthIndex === undefined) return null;
  const d = new Date(Number(year), monthIndex, Number(day));
  return d.toISOString().split("T")[0];
}

/**
 * Extract main content from a CivicPlus newsletter.
 * Returns { date, title, body } or null if parsing fails.
 */
function extractMainContent(raw: string): { date: string; title: string; body: string } | null {
  // Strip leading tabs/spaces from each line
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/^[\t ]+/, "").trimEnd());

  let dateLineIdx = -1;
  let parsedDate: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const d = parseDateLine(lines[i]);
    if (d) {
      parsedDate = d;
      dateLineIdx = i;
      break;
    }
  }

  if (dateLineIdx === -1 || !parsedDate) return null;

  const contentLines: string[] = [];
  for (let i = dateLineIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (
      /^\*{2,}/.test(line.trim()) ||
      /unsubscribe/i.test(line) ||
      /civicplus/i.test(line) ||
      /you are receiving this/i.test(line) ||
      /view.*in.*browser/i.test(line) ||
      /complimentary message/i.test(line)
    ) {
      break;
    }
    contentLines.push(line);
  }

  while (contentLines.length && !contentLines[0].trim()) contentLines.shift();
  while (contentLines.length && !contentLines[contentLines.length - 1].trim()) contentLines.pop();
  if (contentLines.length === 0) return null;

  const title = contentLines[0].trim();
  // Strip inline "View it on website" that sometimes gets appended to the last sentence
  const body = contentLines.slice(1).join("\n")
    .replace(/View it on website\s*$/i, "")
    .trim();

  return { date: parsedDate, title, body };
}

/**
 * Returns true if the email is relevant to parks/recreation.
 * Checks title + body against a list of park-related keywords.
 */
const PARK_KEYWORDS = [
  "park", "parks", "trail", "trails", "playground", "pavilion",
  "recreation", "field", "athletic", "splash pad", "splash",
  "nature", "hiking", "greenway", "open space", "preserve",
  "conservancy", "picnic", "shelter", "disc golf", "fitness station",
  "dog park", "skate", "sports complex", "ballfield", "soccer",
  "baseball", "basketball", "tennis", "pool", "aquatic",
  "liberty township park", "liberty park",
];

function isParkRelated(title: string, body: string): boolean {
  const text = (title + " " + body).toLowerCase();
  return PARK_KEYWORDS.some((kw) => text.includes(kw));
}

async function loadAnnouncementOverrides(): Promise<{
  hidden: Set<string>;
  edited: Map<string, { title: string; date: string; body: string | null }>;
}> {
  const hidden = new Set<string>();
  const edited = new Map<string, { title: string; date: string; body: string | null }>();
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return { hidden, edited };

  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data, error } = await supabase
    .from("announcements")
    .select("gmail_id, title, date, body, hidden");
  if (error || !data) return { hidden, edited };

  for (const row of data) {
    if (row.hidden) hidden.add(row.gmail_id);
    else edited.set(row.gmail_id, { title: row.title, date: row.date, body: row.body });
  }
  return { hidden, edited };
}

function allowedOrigin(req: Request): string | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
  };
}

Deno.serve(async (req: Request) => {
  const origin = allowedOrigin(req);
  if (!origin) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  const responseHeaders = {
    "Content-Type": "application/json",
    ...corsHeaders(origin),
  };

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: responseHeaders,
    });
  }

  const requestUrl = new URL(req.url);
  if ([...requestUrl.searchParams.keys()].length > 0) {
    return new Response(JSON.stringify({ error: "Query parameters are not accepted" }), {
      status: 400,
      headers: responseHeaders,
    });
  }

  if (req.method === "POST") {
    const rawBody = await req.text();
    if (rawBody.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawBody);
        const emptyObject =
          parsed !== null &&
          typeof parsed === "object" &&
          !Array.isArray(parsed) &&
          Object.keys(parsed).length === 0;
        if (!emptyObject) {
          return new Response(JSON.stringify({ error: "Request body is not accepted" }), {
            status: 400,
            headers: responseHeaders,
          });
        }
      } catch {
        return new Response(JSON.stringify({ error: "Request body is not accepted" }), {
          status: 400,
          headers: responseHeaders,
        });
      }
    }
  }

  if (emailCache && Date.now() < emailCache.expiresAt) {
    return new Response(emailCache.body, { headers: responseHeaders });
  }

  try {
    const accessToken = await getAccessToken();

    // Search Gmail for CivicPlus newsletters
    const query = encodeURIComponent(`from:${SENDER_EMAIL}`);
    const listRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${query}&maxResults=20`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!listRes.ok) {
      throw new Error(`Gmail list failed with HTTP ${listRes.status}`);
    }

    const listData = await listRes.json();
    const messages: { id: string }[] = listData.messages ?? [];

    if (messages.length === 0) {
      const body = JSON.stringify([]);
      emailCache = { expiresAt: Date.now() + EMAIL_CACHE_MS, body };
      return new Response(body, { headers: responseHeaders });
    }

    // Fetch and parse each message sequentially to avoid rate limits
    const results: { id: string; title: string; date: string; body: string }[] = [];

    for (const { id } of messages) {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=full`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );

      if (!msgRes.ok) {
        console.warn(`Skipping message ${id}: HTTP ${msgRes.status}`);
        continue;
      }

      const msg = await msgRes.json();
      const headers: { name: string; value: string }[] = msg.payload?.headers ?? [];
      const subject = headers.find((h) => h.name.toLowerCase() === "subject")?.value ?? "(no subject)";

      const rawBody = extractRawBody(msg.payload);
      const content = extractMainContent(rawBody);

      if (!content) {
        console.warn(`Could not extract content from message ${id} — skipping.`);
        continue;
      }

      const title = content.title || subject;

      // Only include emails relevant to parks
      if (!isParkRelated(title, content.body)) {
        console.log(`Skipping non-park email: "${title}"`);
        continue;
      }

      results.push({
        id,
        title,
        date: content.date,
        body: content.body,
      });
    }

    let overrides = { hidden: new Set<string>(), edited: new Map<string, { title: string; date: string; body: string | null }>() };
    try {
      overrides = await loadAnnouncementOverrides();
    } catch {
      console.warn("Could not load announcement overrides");
    }

    const visible = results
      .filter((item) => !overrides.hidden.has(item.id))
      .map((item) => {
        const edit = overrides.edited.get(item.id);
        if (!edit) return item;
        return {
          ...item,
          title: edit.title,
          date: edit.date,
          body: edit.body ?? item.body,
        };
      });

    // Sort newest first
    visible.sort((a, b) => b.date.localeCompare(a.date));

    const body = JSON.stringify(visible);
    emailCache = { expiresAt: Date.now() + EMAIL_CACHE_MS, body };
    return new Response(body, { headers: responseHeaders });

  } catch (err: unknown) {
    const name = err instanceof Error ? err.name : "Error";
    const reason = err instanceof Error ? err.message : "unknown error";
    const safe = reason.replace(/bearer\s+\S+/gi, "bearer redacted").slice(0, 180);
    console.error(`${name}: ${safe}`);
    return new Response(
      JSON.stringify({ error: "Could not load announcements." }),
      { status: 500, headers: responseHeaders }
    );
  }
});
