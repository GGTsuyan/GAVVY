import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const COUPLE_EMAIL = import.meta.env.VITE_COUPLE_EMAIL || 'us@gavvy.app'

export const server = { url, key }

// When the env vars are missing the app runs in "local mode":
// everything is saved in this browser only. Handy for trying it out.
export const supabase = url && key
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } })
  : null

export const isCloud = !!supabase

// Signed out, the server answers with empty lists instead of errors, so check before trusting one
export const signedIn = () => supabase.auth.getSession().then(({ data }) => !!data.session, () => false)
