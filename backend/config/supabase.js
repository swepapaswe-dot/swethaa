const { createClient } = require('@supabase/supabase-js');

const rawUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseUrl = rawUrl.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

let supabase = null;

if (supabaseUrl && supabaseKey) {
  supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}

async function checkSupabaseConnection() {
  if (!supabaseUrl || !supabaseKey || !supabase) {
    return { connected: false, reason: 'SUPABASE_URL or SUPABASE_ANON_KEY is missing in .env' };
  }

  try {
    const { count, error, status } = await supabase
      .from('users')
      .select('id', { count: 'exact', head: true });

    // PGRST205 / 404 means connected to Supabase, but schema.sql hasn't been run yet
    if (!error) {
      return {
        connected: true,
        status,
        url: supabaseUrl,
        schemaReady: true,
        usersCount: count ?? 0,
        message: 'Connected to Supabase and schema tables are ready.'
      };
    }

    if (error.code === 'PGRST205' || status === 404) {
      return {
        connected: true,
        status,
        url: supabaseUrl,
        schemaReady: false,
        message: 'Connected to Supabase, but tables are not created yet. Run supabase/schema.sql in SQL Editor.'
      };
    }

    return {
      connected: false,
      status,
      url: supabaseUrl,
      message: error.message
    };
  } catch (err) {
    return {
      connected: false,
      url: supabaseUrl,
      message: err.message
    };
  }
}

module.exports = { supabase, checkSupabaseConnection };
