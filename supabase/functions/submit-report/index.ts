import { createClient } from "@supabase/supabase-js"

const supabaseUrl = Deno.env.get("SUPABASE_URL")
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

const MAX_REQUESTS = 5
const GLOBAL_MAX_REQUESTS = 30
const ACTION = "submit_report"
const GLOBAL_ACTION = "submit_report_global"

function allowedOrigin(req: Request): string | null {
  const origin = req.headers.get("origin")
  if (!origin) return null
  const allowed = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
  return allowed.includes(origin) ? origin : null
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    Vary: "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  }
}

// cf-connecting-ip is the caller’s public address. sb-forwarded-for carries
// the same address when that header is absent. x-real-ip is not set, and the
// last x-forwarded-for hop is a rotating edge address.
function clientAddress(req: Request): string {
  const connecting = req.headers.get("cf-connecting-ip")?.trim()
  if (connecting) return connecting

  const forwarded = req.headers.get("sb-forwarded-for")?.trim()
  if (forwarded) return forwarded

  return "unknown"
}

Deno.serve(async (req) => {
  const origin = allowedOrigin(req)
  if (!origin) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    })
  }

  const headers = {
    "Content-Type": "application/json",
    ...corsHeaders(origin),
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers,
    })
  }

  const ip = clientAddress(req)

  const { data: allowed, error } = await supabase.rpc("check_rate_limit", {
    p_ip: ip,
    p_action: ACTION,
    p_max: MAX_REQUESTS,
    p_window: "1 hour",
  })

  if (error || allowed == null) {
    console.error("Rate limit check failed")
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers,
    })
  }

  if (!allowed) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), {
      status: 429,
      headers,
    })
  }

  const { data: globalAllowed, error: globalError } = await supabase.rpc("check_rate_limit", {
    p_ip: "global",
    p_action: GLOBAL_ACTION,
    p_max: GLOBAL_MAX_REQUESTS,
    p_window: "1 hour",
  })

  if (globalError || globalAllowed == null) {
    console.error("Global rate limit check failed")
    return new Response(JSON.stringify({ error: "Internal error" }), {
      status: 500,
      headers,
    })
  }

  if (!globalAllowed) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), {
      status: 429,
      headers,
    })
  }

  try {
    await supabase
      .from("rate_limits")
      .delete()
      .lt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
  } catch {
    console.error("Rate limit cleanup failed")
  }

  let body: Record<string, unknown>
  try {
    const parsed = await req.json()
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return new Response(JSON.stringify({ error: "Invalid JSON" }), {
        status: 400,
        headers,
      })
    }
    body = parsed as Record<string, unknown>
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers,
    })
  }

  const parkId = body.park_id
  const typeOfIssue = body.type_of_issue
  const briefDescription = body.brief_description
  const detailedDescription = body.detailed_description

  if (
    typeof parkId !== "string" ||
    typeof typeOfIssue !== "string" ||
    typeof briefDescription !== "string" ||
    typeof detailedDescription !== "string" ||
    !parkId ||
    !typeOfIssue ||
    !briefDescription ||
    !detailedDescription
  ) {
    return new Response(JSON.stringify({ error: "Missing required fields" }), {
      status: 400,
      headers,
    })
  }

  const email = typeof body.email === "string" && body.email ? body.email : null
  const imageUrl = typeof body.image_url === "string" && body.image_url ? body.image_url : null

  const { error: insertError } = await supabase.from("reports").insert({
    park_id: parkId,
    type_of_issue: typeOfIssue,
    brief_description: briefDescription,
    detailed_description: detailedDescription,
    email,
    image_url: imageUrl,
    status: "pending",
    created_at: new Date().toISOString(),
  })

  if (insertError) {
    console.error("Report insert failed")
    return new Response(JSON.stringify({ error: "Failed to submit report" }), {
      status: 500,
      headers,
    })
  }

  return new Response(JSON.stringify({
    success: true,
    message: "Report submitted successfully",
  }), {
    status: 200,
    headers,
  })
})
