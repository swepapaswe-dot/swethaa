/* ==========================================================================
   Notifications Center Page
   ========================================================================== */

window.CF = window.CF || {};
CF.pages = CF.pages || {};

(function (CF) {
  let state = { unreadOnly: false, type: '', items: [] };

  function styleMeta(type) {
    switch (type) {
      case 'task_assigned': return { cls: 'task', icon: CF.icon('tasks'), label: 'Task Assigned' };
      case 'task_completed': return { cls: 'leave', icon: CF.icon('check'), label: 'Task Completed' };
      case 'deadline_reminder': return { cls: 'deadline', icon: CF.icon('clock'), label: '24h Deadline' };
      case 'leave_approved': return { cls: 'leave', icon: CF.icon('check'), label: 'Leave Approved' };
      case 'leave_rejected': return { cls: 'leave-rej', icon: CF.icon('alert'), label: 'Leave Rejected' };
      case 'leave_requested': return { cls: 'system', icon: CF.icon('calendar'), label: 'Leave Request' };
      default: return { cls: 'system', icon: CF.icon('bell'), label: 'System' };
    }
  }

  function renderList(container) {
    const list = container.querySelector('#notif-list-container');
    if (!list) return;

    if (!state.items.length) {
      list.innerHTML = CF.emptyState('All Caught Up', state.unreadOnly ? 'No unread notifications right now.' : 'You have no notifications yet.');
      return;
    }

    list.innerHTML = state.items
      .map((n) => {
        const meta = styleMeta(n.type);
        return `
          <div class="notif-item ${n.isRead ? '' : 'unread'}" data-id="${n._id}">
            <div class="notif-icon ${meta.cls}">${meta.icon}</div>
            <div style="min-width:0;flex:1;">
              <div class="flex items-center justify-between flex-wrap gap-2">
                <div class="flex items-center gap-2">
                  <strong style="font-size:14px;">${CF.escapeHtml(n.title)}</strong>
                  <span class="badge badge-blue no-dot" style="font-size:10.5px;padding:2px 8px;">${meta.label}</span>
                  ${n.isRead ? '' : '<span class="badge badge-amber no-dot" style="font-size:10.5px;padding:2px 8px;">Unread</span>'}
                </div>
                <span class="text-xs text-muted">${CF.timeAgo(n.createdAt)}</span>
              </div>
              <p class="text-secondary mt-1" style="font-size:13.5px;">${CF.escapeHtml(n.message)}</p>
              <div class="flex gap-2 mt-2">
                ${!n.isRead ? `<button type="button" class="btn btn-soft btn-sm" data-mark-read="${n._id}">Mark as Read</button>` : ''}
                <button type="button" class="btn btn-secondary btn-sm text-danger" data-del-notif="${n._id}">Remove</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    list.querySelectorAll('[data-mark-read]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await CF.api.patch(`/api/notifications/${btn.getAttribute('data-mark-read')}/read`);
          CF.updateUnreadBadge(res.unreadCount || 0);
          await loadNotifications(container);
        } catch (err) {
          CF.toast(err.message, 'error');
        }
      });
    });

    list.querySelectorAll('[data-del-notif]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await CF.api.del(`/api/notifications/${btn.getAttribute('data-del-notif')}`);
          CF.updateUnreadBadge(res.unreadCount || 0);
          CF.toast('Notification removed.', 'success');
          await loadNotifications(container);
        } catch (err) {
          CF.toast(err.message, 'error');
        }
      });
    });
  }

  async function loadNotifications(container) {
    const res = await CF.api.get('/api/notifications', {
      unreadOnly: state.unreadOnly ? 'true' : '',
      type: state.type
    });
    state.items = res.data || [];
    CF.updateUnreadBadge(res.unreadCount || 0);
    const label = container.querySelector('#notif-unread-label');
    if (label) label.textContent = `${res.unreadCount || 0} unread`;
    renderList(container);
  }

  CF.pages.notifications = {
    title: 'Notifications',
    subtitle: () => 'Task assignments, 24-hour deadline reminders & leave updates',
    async render(container) {
      state = { unreadOnly: false, type: '', items: [] };

      container.innerHTML = `
        <div class="view-enter">
          <div class="section-header">
            <div class="toolbar">
              <div class="tabs" style="margin-bottom:0;">
                <button type="button" class="tab-btn active" data-filter="all">All</button>
                <button type="button" class="tab-btn" data-filter="unread">Unread Only</button>
              </div>
              <select class="filter-select" id="notif-type-filter">
                <option value="">All Types</option>
                <option value="task_assigned">Task Assigned</option>
                <option value="deadline_reminder">Deadline Within 24h</option>
                <option value="leave_approved">Leave Approved</option>
                <option value="leave_rejected">Leave Rejected</option>
                ${CF.user.role === 'admin' ? '<option value="leave_requested">Leave Requests</option><option value="task_completed">Task Completed</option>' : ''}
              </select>
              <span id="notif-unread-label" class="text-sm text-muted fw-500"></span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="mark-all-read-btn">${CF.icon('check')} Mark All Read</button>
          </div>

          <div class="card">
            <div id="notif-list-container">${CF.loader('Loading notifications...')}</div>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          container.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          state.unreadOnly = btn.getAttribute('data-filter') === 'unread';
          loadNotifications(container);
        });
      });

      container.querySelector('#notif-type-filter').addEventListener('change', (e) => {
        state.type = e.target.value;
        loadNotifications(container);
      });

      container.querySelector('#mark-all-read-btn').addEventListener('click', async () => {
        try {
          const res = await CF.api.patch('/api/notifications/mark-all-read');
          CF.updateUnreadBadge(0);
          CF.toast(res.message || 'All notifications marked as read.', 'success');
          loadNotifications(container);
        } catch (err) {
          CF.toast(err.message, 'error');
        }
      });

      await loadNotifications(container);
    }
  };
})(window.CF);
