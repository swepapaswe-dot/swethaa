const express = require('express');
const { supabase } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/validate');
const { checkUpcomingDeadlines } = require('../services/notificationService');
const { mapNotification } = require('../services/supabaseMapper');

const router = express.Router();

router.use(authenticate);

// GET /api/notifications
router.get('/', async (req, res, next) => {
  try {
    await checkUpcomingDeadlines(req.user.role === 'employee' ? req.user.id : null).catch(() => {});

    const { unreadOnly, type } = req.query;
    let query = supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', req.user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    if (unreadOnly === 'true') query = query.eq('is_read', false);
    if (type && type.trim()) query = query.eq('type', type.trim());

    const [{ data, error }, { count: unreadCount }] = await Promise.all([
      query,
      supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', req.user.id).eq('is_read', false)
    ]);

    if (error) return next(error);

    return res.json({
      success: true,
      unreadCount: unreadCount || 0,
      data: (data || []).map(mapNotification)
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/notifications/unread-count
router.get('/unread-count', async (req, res, next) => {
  try {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', req.user.id)
      .eq('is_read', false);

    if (error) return next(error);
    return res.json({ success: true, unreadCount: count || 0 });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/notifications/mark-all-read
router.patch('/mark-all-read', async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('recipient_id', req.user.id)
      .eq('is_read', false)
      .select('id');

    if (error) return next(error);
    return res.json({
      success: true,
      message: `Marked ${(data || []).length} notification(s) as read.`,
      unreadCount: 0
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: notification, error } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('recipient_id', req.user.id)
      .select()
      .maybeSingle();

    if (error) return next(error);
    if (!notification) return res.status(404).json({ success: false, message: 'Notification not found.' });

    const { count: unreadCount } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', req.user.id)
      .eq('is_read', false);

    return res.json({
      success: true,
      message: 'Notification marked as read.',
      unreadCount: unreadCount || 0,
      data: mapNotification(notification)
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/notifications/:id
router.delete('/:id', validateObjectIdParam('id'), async (req, res, next) => {
  try {
    const { data: deleted, error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', req.params.id)
      .eq('recipient_id', req.user.id)
      .select('id')
      .maybeSingle();

    if (error) return next(error);
    if (!deleted) return res.status(404).json({ success: false, message: 'Notification not found.' });

    const { count: unreadCount } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', req.user.id)
      .eq('is_read', false);

    return res.json({ success: true, message: 'Notification deleted.', unreadCount: unreadCount || 0 });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
