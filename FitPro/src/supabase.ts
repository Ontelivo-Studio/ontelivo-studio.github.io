import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Bez ovih promenljivih aplikacija radi u demo režimu (podaci samo u browseru). */
export const supabase = url && key ? createClient(url, key) : null
export const REMOTE = supabase !== null
