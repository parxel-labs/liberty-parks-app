import { createClient } from "@supabase/supabase-js"

// Deletes the signed-in user's account. Required by App Store review for apps
// that let people create an account.
//
// The caller's own access token identifies the account; there is no way to
// name a different user. Votes are removed first because voting.user_id
// references auth.users without ON DELETE CASCADE. The profile row cascades.
// Reports are not linked to the auth user and are kept.

const supabaseUrl = Deno.env.get("SUPABASE_URL")
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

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
    "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey",
  }
}

Deno.serve(async (req) => {
  const origin = allowedOrigin(req)
  if (!origin) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    })
  }

  const headers = { "Content-Type": "application/json", ...corsHeaders(origin) }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) })
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers })
  }

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim()
  if (!token) {
    return new Response(JSON.stringify({ error: "Not signed in" }), { status: 401, headers })
  }

  const { data: userData, error: userError } = await admin.auth.getUser(token)
  const userId = userData?.user?.id
  if (userError || !userId) {
    return new Response(JSON.stringify({ error: "Not signed in" }), { status: 401, headers })
  }

  const { error: votesError } = await admin.from("voting").delete().eq("user_id", userId)
  if (votesError) {
    console.error("Vote delete failed")
    return new Response(JSON.stringify({ error: "Could not delete your account." }), {
      status: 500,
      headers,
    })
  }

  // Park review photos live in a folder named after the user. The reviews
  // themselves are deleted with the account; remove the files too.
  const { data: photos } = await admin.storage.from("park-review-photos").list(userId, { limit: 1000 })
  if (photos?.length) {
    const { error: photosError } = await admin.storage
      .from("park-review-photos")
      .remove(photos.map((f) => `${userId}/${f.name}`))
    if (photosError) console.error("Review photo delete failed")
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) {
    console.error(`Account delete failed: ${deleteError.name}`)
    return new Response(JSON.stringify({ error: "Could not delete your account." }), {
      status: 500,
      headers,
    })
  }

  return new Response(JSON.stringify({ success: true }), { status: 200, headers })
})
