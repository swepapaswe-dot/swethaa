/* ==========================================================================
   CorpFlow Main App Shell, Auth Hydration, Navigation & Router
   ========================================================================== */

window.CF = window.CF || {};

(function (CF) {
  const NAV_ITEMS = [
    { key: 'dashboard', label: 'Dashboard', icon: 'dashboard', section: 'Main' },
    { key: 'crm', label: 'CRM Clients', icon: 'crm', section: 'Operations' },
    { key: 'projects', label: 'Projects', icon: 'projects', section: 'Operations' },
    { key: 'ems', label: 'EMS & HR', icon: 'ems', section: 'Operations' },
    { key: 'tasks', label: 'Tasks', icon: 'tasks', section: 'Operations' },
    { key: 'notifications', label: 'Notifications', icon: 'bell', section: 'System', badge: true }
  ];

  let currentPage = 'dashboard';

  CF.updateUnreadBadge = function (count) {
    const n = Math.max(0, Number(count) || 0);
    const topBadge = document.getElementById('topbar-notif-badge');
    const navBadge = document.getElementById('nav-notif-badge');

    [topBadge, navBadge].forEach((el) => {
      if (!el) return;
      if (n > 0) {
        el.textContent = n > 99 ? '99+' : String(n);
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });
  };

  CF.refreshUnreadCount = async function () {
    try {
      const res = await CF.api.get('/api/notifications/unread-count');
      CF.updateUnreadBadge(res.unreadCount || 0);
    } catch (_err) {
      // Ignore silent background poll failures
    }
  };

  function buildSidebar() {
    const nav = document.getElementById('sidebar-nav');
    const sections = {};
    NAV_ITEMS.forEach((item) => {
      if (!sections[item.section]) sections[item.section] = [];
      sections[item.section].push(item);
    });

    nav.innerHTML = Object.entries(sections)
      .map(
        ([label, items]) => `
        <div class="nav-section-label">${label}</div>
        ${items
          .map(
            (item) => `
          <button type="button" class="nav-item" data-page="${item.key}">
            ${CF.icon(item.icon)}
            <span>${item.label}</span>
            ${item.badge ? '<span id="nav-notif-badge" class="nav-badge hidden">0</span>' : ''}
          </button>`
          )
          .join('')}
      `
      )
      .join('');

    nav.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        CF.navigate(btn.getAttribute('data-page'));
        closeMobileSidebar();
      });
    });
  }

  function closeMobileSidebar() {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('open');
  }

  function openChangePasswordModal() {
    CF.openModal({
      title: 'Change Account Password',
      size: 'sm',
      bodyHtml: `
        <div id="pwd-err" class="form-error hidden"></div>
        <form id="pwd-form" class="form-grid" style="grid-template-columns:1fr;">
          <div class="form-group">
            <label class="form-label">Current Password</label>
            <input class="form-control" type="password" name="currentPassword" required />
          </div>
          <div class="form-group">
            <label class="form-label">New Password (min 6 characters)</label>
            <input class="form-control" type="password" name="newPassword" required />
          </div>
          <div class="form-group">
            <label class="form-label">Confirm New Password</label>
            <input class="form-control" type="password" name="confirmPassword" required />
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-pwd-btn">Update Password</button>
      `,
      onMount(overlay, close) {
        overlay.querySelector('#save-pwd-btn').addEventListener('click', async () => {
          const err = overlay.querySelector('#pwd-err');
          err.classList.add('hidden');
          const fd = Object.fromEntries(new FormData(overlay.querySelector('#pwd-form')).entries());
          if (!fd.currentPassword || !fd.newPassword) {
            err.textContent = 'All fields are required.';
            err.classList.remove('hidden');
            return;
          }
          if (fd.newPassword !== fd.confirmPassword) {
            err.textContent = 'New password and confirmation do not match.';
            err.classList.remove('hidden');
            return;
          }
          try {
            await CF.api.post('/api/auth/change-password', {
              currentPassword: fd.currentPassword,
              newPassword: fd.newPassword
            });
            CF.toast('Password updated successfully.', 'success');
            close();
          } catch (ex) {
            err.textContent = ex.message;
            err.classList.remove('hidden');
          }
        });
      }
    });
  }

  async function toggleNotifDropdown() {
    const dd = document.getElementById('notif-dropdown');
    const isHidden = dd.classList.contains('hidden');
    if (!isHidden) {
      dd.classList.add('hidden');
      return;
    }

    dd.classList.remove('hidden');
    const list = document.getElementById('notif-dropdown-list');
    list.innerHTML = CF.loader('Loading...');

    try {
      const res = await CF.api.get('/api/notifications');
      const items = (res.data || []).slice(0, 6);
      CF.updateUnreadBadge(res.unreadCount || 0);

      if (!items.length) {
        list.innerHTML = '<div style="padding:24px;text-align:center;" class="text-muted text-sm">No notifications yet.</div>';
        return;
      }

      list.innerHTML = items
        .map(
          (n) => `
          <div class="notif-dropdown-item ${n.isRead ? '' : 'unread'}" data-dd-read="${n._id}">
            <div style="width:8px;height:8px;border-radius:50%;background:${n.isRead ? 'transparent' : 'var(--primary)'};margin-top:6px;flex-shrink:0;"></div>
            <div style="min-width:0;flex:1;">
              <div class="fw-600 text-sm">${CF.escapeHtml(n.title)}</div>
              <div class="text-xs text-secondary">${CF.escapeHtml(n.message)}</div>
              <div class="text-xs text-muted mt-1">${CF.timeAgo(n.createdAt)}</div>
            </div>
          </div>`
        )
        .join('');

      list.querySelectorAll('[data-dd-read]').forEach((el) => {
        el.addEventListener('click', async () => {
          const id = el.getAttribute('data-dd-read');
          try {
            const r = await CF.api.patch(`/api/notifications/${id}/read`);
            CF.updateUnreadBadge(r.unreadCount || 0);
            el.classList.remove('unread');
          } catch (_e) {}
        });
      });
    } catch (err) {
      list.innerHTML = `<div style="padding:18px;" class="text-danger text-sm">${CF.escapeHtml(err.message)}</div>`;
    }
  }

  CF.navigate = async function (pageKey, updateHash = true) {
    const key = CF.pages[pageKey] ? pageKey : 'dashboard';
    currentPage = key;
    if (updateHash) {
      window.location.hash = `#${key}`;
    }

    CF.charts.destroyAll();

    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-page') === key);
    });

    const page = CF.pages[key];
    document.getElementById('page-title').textContent = page.title;
    document.getElementById('page-subtitle').textContent =
      typeof page.subtitle === 'function' ? page.subtitle() : page.subtitle;

    const main = document.getElementById('main-content');
    try {
      await page.render(main);
    } catch (err) {
      main.innerHTML = `
        <div class="card">
          <div class="card-body text-center">
            <h3 class="text-danger mb-2">Failed to load page</h3>
            <p class="text-muted mb-3">${CF.escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-primary" id="retry-page-btn">Retry</button>
          </div>
        </div>
      `;
      main.querySelector('#retry-page-btn').addEventListener('click', () => CF.navigate(key, false));
    }
  };

  async function doLogout() {
    try {
      await CF.api.post('/api/auth/logout');
    } catch (_err) {
      // Proceed to login regardless
    }
    window.location.replace('/login');
  }

  async function boot() {
    try {
      const res = await CF.api.get('/api/auth/me');
      CF.user = res.user;
    } catch (_err) {
      window.location.replace('/login');
      return;
    }

    // Hydrate user chrome
    document.getElementById('sidebar-avatar').textContent = CF.initials(CF.user.name);
    document.getElementById('sidebar-user-name').textContent = CF.user.name;
    document.getElementById('sidebar-user-role').textContent =
      CF.user.role === 'admin' ? 'Administrator' : `${CF.user.designation || 'Employee'}`;

    const roleChip = document.getElementById('role-chip');
    roleChip.textContent = CF.user.role === 'admin' ? 'Admin Access' : 'Employee Portal';
    roleChip.classList.toggle('employee', CF.user.role !== 'admin');

    buildSidebar();

    // Events
    document.getElementById('menu-toggle').addEventListener('click', () => {
      document.getElementById('sidebar').classList.toggle('open');
      document.getElementById('sidebar-backdrop').classList.toggle('open');
    });
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    document.getElementById('sidebar-logout-btn').addEventListener('click', doLogout);
    document.getElementById('topbar-logout-btn').addEventListener('click', doLogout);
    document.getElementById('change-pwd-btn').addEventListener('click', openChangePasswordModal);

    document.getElementById('notif-bell-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNotifDropdown();
    });

    document.getElementById('dropdown-mark-all').addEventListener('click', async () => {
      try {
        await CF.api.patch('/api/notifications/mark-all-read');
        CF.updateUnreadBadge(0);
        CF.toast('All notifications marked as read.', 'success');
        document.getElementById('notif-dropdown').classList.add('hidden');
        if (currentPage === 'notifications') CF.navigate('notifications', false);
      } catch (err) {
        CF.toast(err.message, 'error');
      }
    });

    document.getElementById('dropdown-view-all').addEventListener('click', () => {
      document.getElementById('notif-dropdown').classList.add('hidden');
      CF.navigate('notifications');
    });

    document.addEventListener('click', (e) => {
      const wrap = document.querySelector('.notif-wrapper');
      if (wrap && !wrap.contains(e.target)) {
        document.getElementById('notif-dropdown').classList.add('hidden');
      }
    });

    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace('#', '');
      if (hash && hash !== currentPage && CF.pages[hash]) {
        CF.navigate(hash, false);
      }
    });

    // Show shell
    document.getElementById('app-loading').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');

    const initialHash = window.location.hash.replace('#', '') || 'dashboard';
    await CF.navigate(initialHash, true);
    CF.refreshUnreadCount();

    // Poll unread badge gently every 60s
    setInterval(() => CF.refreshUnreadCount(), 60000);
  }

  document.addEventListener('DOMContentLoaded', boot);
})(window.CF);
