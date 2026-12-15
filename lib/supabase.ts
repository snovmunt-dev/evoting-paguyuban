import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

// Hanya anon key yang dipakai di browser; keamanan data dijaga oleh RLS.
export const supabase = createClient(url ?? "http://localhost:54321", key ?? "belum-diisi");
