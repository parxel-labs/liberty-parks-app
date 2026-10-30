import { createClient } from "@supabase/supabase-js"

const supabaseUrl = Deno.env.get("SUPABASE_URL")
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

const MAX_REQUESTS = 5
const ACTION = "submit_report"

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

// The first x-forwarded-for value is whatever the caller sent. The Supabase
// edge proxy sets x-real-ip to the connecting address. If that header is
// absent, the last x-forwarded-for hop is the one a proxy appends.
function clientAddress(req: Request): string {
  const realIp = req.headers.get("x-real-ip")?.trim()
  if (realIp) return realIp

  const hops = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
  return hops.length > 0 ? hops[hops.length - 1] : "unknown"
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
