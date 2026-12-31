const { supabase } = require('../config/supabase');
const { mapActivity } = require('./supabaseMapper');

async function logActivity({ actor, action, module, details = '', targetId = null }) {
  try {
    await supabase.from('activity_logs').insert({
      actor_id: actor ? actor.id || actor._id : null,
      actor_name: actor ? actor.name : 'System',
      action,
      module,
      details: String(details).slice(0, 500),
      target_id: targetId
    });
  } catch (err) {
    console.error('[ActivityLog Error]', err.message);
  }
}

async function getRecentActivity(limit = 12) {
  const { data, error } = await supabase
    .from('activity_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return [];
  return (data || []).map(mapActivity);
}

module.exports = { logActivity, getRecentActivity };
