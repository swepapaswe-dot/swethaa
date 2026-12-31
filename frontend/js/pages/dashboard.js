/* ==========================================================================
   Dashboard Page (Admin & Employee role-based views)
   ========================================================================== */

window.CF = window.CF || {};
CF.pages = CF.pages || {};

(function (CF) {
  function notifIconClass(type) {
    if (type === 'deadline_reminder') return 'deadline';
    if (type === 'leave_approved') return 'leave';
    if (type === 'leave_rejected') return 'leave-rej';
    if (type === 'task_assigned' || type === 'task_completed') return 'task';
    return 'system';
  }

  function notifIconSvg(type) {
    if (type === 'deadline_reminder') return CF.icon('clock');
    if (type === 'leave_approved') return CF.icon('check');
    if (type === 'leave_rejected') return CF.icon('alert');
    if (type === 'task_assigned' || type === 'task_completed') return CF.icon('tasks');
    return CF.icon('bell');
  }

  async function renderAdminDashboard(container) {
    const res = await CF.api.get('/api/dashboard/admin');
    const { totals, charts, recentActivity, upcomingTasks, recentNotifications } = res.data;

    CF.updateUnreadBadge(totals.unreadNotifications || 0);

    container.innerHTML = `
      <div class="view-enter">
        <div class="welcome-banner">
          <div>
            <h2>Good day, ${CF.escapeHtml(CF.user.name.split(' ')[0])}</h2>
            <p>Company-wide snapshot: ${totals.todayPresent} employee(s) checked in today &middot; ${totals.pendingLeaves} pending leave request(s).</p>
          </div>
          <div class="welcome-actions">
            <button type="button" class="btn btn-white btn-sm" data-nav="crm">${CF.icon('plus')} Add Client</button>
            <button type="button" class="btn btn-ghost-white btn-sm" data-nav="tasks">${CF.icon('tasks')} Assign Task</button>
            <button type="button" class="btn btn-ghost-white btn-sm" data-nav="ems">${CF.icon('ems')} Manage Staff</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Total Employees</div>
              <div class="kpi-value">${totals.employees}</div>
              <div class="kpi-meta">${totals.todayPresent} present today</div>
            </div>
            <div class="kpi-icon blue">${CF.icon('ems')}</div>
          </div>
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Total Clients</div>
              <div class="kpi-value">${totals.clients}</div>
              <div class="kpi-meta">Active CRM accounts</div>
            </div>
            <div class="kpi-icon sky">${CF.icon('crm')}</div>
          </div>
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Total Projects</div>
              <div class="kpi-value">${totals.projects}</div>
              <div class="kpi-meta">${charts.projectsByStatus['In Progress'] || 0} in progress</div>
            </div>
            <div class="kpi-icon purple">${CF.icon('projects')}</div>
          </div>
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Total Tasks</div>
              <div class="kpi-value">${totals.tasks}</div>
              <div class="kpi-meta">${charts.tasksByStatus.Completed || 0} completed</div>
            </div>
            <div class="kpi-icon green">${CF.icon('tasks')}</div>
          </div>
        </div>

        <div class="grid-2 mb-4">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Tasks by Status</div>
                <div class="card-subtitle">Execution overview across teams</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="tasks">View Tasks</button>
            </div>
            <div class="card-body">
              <div class="chart-box"><canvas id="chart-task-status"></canvas></div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Projects Pipeline</div>
                <div class="card-subtitle">Distribution by current stage</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="projects">View Projects</button>
            </div>
            <div class="card-body">
              <div class="chart-box"><canvas id="chart-project-status"></canvas></div>
            </div>
          </div>
        </div>

        <div class="grid-2 mb-4">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Monthly Payroll Trend</div>
                <div class="card-subtitle">Net salary disbursements (recent months)</div>
              </div>
            </div>
            <div class="card-body">
              <div class="chart-box"><canvas id="chart-payroll-trend"></canvas></div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Headcount by Department</div>
                <div class="card-subtitle">Active employee distribution</div>
              </div>
            </div>
            <div class="card-body">
              <div class="chart-box"><canvas id="chart-departments"></canvas></div>
            </div>
          </div>
        </div>

        <div class="grid-2-1">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Upcoming Task Deadlines</div>
                <div class="card-subtitle">Prioritized incomplete work items</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="tasks">Manage</button>
            </div>
            <div class="table-wrap">
              ${
                upcomingTasks.length
                  ? `<table>
                      <thead>
                        <tr><th>Task</th><th>Assignee</th><th>Priority</th><th>Deadline</th><th>Status</th></tr>
                      </thead>
                      <tbody>
                        ${upcomingTasks
                          .map(
                            (t) => `
                          <tr>
                            <td>
                              <div class="fw-600">${CF.escapeHtml(t.title)}</div>
                              <div class="text-xs text-muted">${CF.escapeHtml(t.project ? `${t.project.code} – ${t.project.name}` : 'General')}</div>
                            </td>
                            <td>${CF.escapeHtml(t.assignedTo?.name || 'Unassigned')}</td>
                            <td>${CF.badge(t.priority)}</td>
                            <td>
                              <span class="${CF.isOverdue(t) ? 'text-danger fw-600' : CF.isDueWithin24h(t) ? 'fw-600' : ''}">
                                ${CF.formatDate(t.deadline)}
                              </span>
                            </td>
                            <td>${CF.badge(t.status)}</td>
                          </tr>`
                          )
                          .join('')}
                      </tbody>
                    </table>`
                  : CF.emptyState('All Caught Up', 'No pending upcoming tasks right now.')
              }
            </div>
          </div>

          <div class="flex" style="flex-direction:column;gap:18px;">
            <div class="card">
              <div class="card-header">
                <div>
                  <div class="card-title">Recent Activity</div>
                  <div class="card-subtitle">Latest system actions</div>
                </div>
              </div>
              <div class="activity-list">
                ${
                  recentActivity.length
                    ? recentActivity
                        .slice(0, 6)
                        .map(
                          (a) => `
                        <div class="activity-item">
                          <div class="activity-dot">${CF.icon('activity')}</div>
                          <div style="min-width:0;flex:1;">
                            <div class="fw-600 text-sm">${CF.escapeHtml(a.action)} <span class="badge badge-gray no-dot" style="padding:1px 7px;font-size:10.5px;margin-left:4px;">${CF.escapeHtml(a.module)}</span></div>
                            <div class="text-xs text-secondary mt-1">${CF.escapeHtml(a.details || a.actorName)}</div>
                            <div class="text-xs text-muted mt-1">${CF.timeAgo(a.createdAt)}</div>
                          </div>
                        </div>`
                        )
                        .join('')
                    : CF.emptyState('No Activity Yet', 'Actions performed in CorpFlow will appear here.')
                }
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div class="card-title">Notifications</div>
                <button type="button" class="btn btn-soft btn-sm" data-nav="notifications">View all</button>
              </div>
              <div>
                ${
                  recentNotifications.length
                    ? recentNotifications
                        .slice(0, 4)
                        .map(
                          (n) => `
                        <div class="notif-item ${n.isRead ? '' : 'unread'}" style="padding:12px 16px;">
                          <div class="notif-icon ${notifIconClass(n.type)}" style="width:34px;height:34px;">${notifIconSvg(n.type)}</div>
                          <div style="min-width:0;flex:1;">
                            <div class="fw-600 text-sm">${CF.escapeHtml(n.title)}</div>
                            <div class="text-xs text-secondary">${CF.escapeHtml(n.message)}</div>
                          </div>
                        </div>`
                        )
                        .join('')
                    : CF.emptyState('No Alerts', 'You are all caught up.')
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    CF.charts.renderTaskStatusChart('chart-task-status', charts.tasksByStatus);
    CF.charts.renderProjectStatusChart('chart-project-status', charts.projectsByStatus);
    CF.charts.renderPayrollTrendChart('chart-payroll-trend', charts.monthlyPayroll);
    CF.charts.renderDepartmentChart('chart-departments', charts.departments);

    container.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => CF.navigate(btn.getAttribute('data-nav')));
    });
  }

  async function renderEmployeeDashboard(container) {
    const res = await CF.api.get('/api/dashboard/employee');
    const { totals, todayAttendance, latestSalary, charts, myTasks, recentNotifications } = res.data;

    CF.updateUnreadBadge(totals.unreadNotifications || 0);

    const attStatus = todayAttendance
      ? todayAttendance.checkOut
        ? `Checked out at ${todayAttendance.checkOut} (${todayAttendance.workHours} hrs)`
        : `Checked in at ${todayAttendance.checkIn} (${todayAttendance.status})`
      : 'Not checked in yet today';

    container.innerHTML = `
      <div class="view-enter">
        <div class="welcome-banner">
          <div>
            <h2>Welcome back, ${CF.escapeHtml(CF.user.name.split(' ')[0])}</h2>
            <p>${CF.escapeHtml(CF.user.designation)} &middot; ${CF.escapeHtml(CF.user.department)} &middot; ${CF.escapeHtml(attStatus)}</p>
          </div>
          <div class="welcome-actions">
            <button type="button" class="btn btn-white btn-sm" data-nav="tasks">${CF.icon('tasks')} My Tasks</button>
            <button type="button" class="btn btn-ghost-white btn-sm" data-nav="ems">${CF.icon('clock')} Attendance &amp; Leave</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Assigned Tasks</div>
              <div class="kpi-value">${totals.totalTasks}</div>
              <div class="kpi-meta">${totals.pendingTasks} pending &middot; ${totals.inProgressTasks} in progress</div>
            </div>
            <div class="kpi-icon blue">${CF.icon('tasks')}</div>
          </div>
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Completed Tasks</div>
              <div class="kpi-value">${totals.completedTasks}</div>
              <div class="kpi-meta">Great progress</div>
            </div>
            <div class="kpi-icon green">${CF.icon('check')}</div>
          </div>
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Assigned Clients</div>
              <div class="kpi-value">${totals.assignedClients}</div>
              <div class="kpi-meta">View in CRM</div>
            </div>
            <div class="kpi-icon sky">${CF.icon('crm')}</div>
          </div>
          <div class="kpi-card">
            <div>
              <div class="kpi-label">Latest Net Pay</div>
              <div class="kpi-value" style="font-size:23px;">${latestSalary ? CF.formatCurrency(latestSalary.netSalary) : '—'}</div>
              <div class="kpi-meta">${latestSalary ? `${CF.MONTHS[latestSalary.month - 1]} ${latestSalary.year}` : 'No payslip yet'}</div>
            </div>
            <div class="kpi-icon purple">${CF.icon('dollar')}</div>
          </div>
        </div>

        <div class="grid-2-1">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">My Tasks</div>
                <div class="card-subtitle">Quickly update status or view deadlines</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="tasks">Open Tasks</button>
            </div>
            <div class="table-wrap">
              ${
                myTasks.length
                  ? `<table>
                      <thead><tr><th>Task</th><th>Priority</th><th>Deadline</th><th>Status</th></tr></thead>
                      <tbody>
                        ${myTasks
                          .map(
                            (t) => `
                          <tr>
                            <td>
                              <div class="fw-600">${CF.escapeHtml(t.title)}</div>
                              <div class="text-xs text-muted">${CF.escapeHtml(t.project ? t.project.name : 'General')}</div>
                            </td>
                            <td>${CF.badge(t.priority)}</td>
                            <td>
                              <span class="${CF.isOverdue(t) ? 'text-danger fw-600' : CF.isDueWithin24h(t) ? 'fw-600' : ''}">
                                ${CF.formatDate(t.deadline)}
                              </span>
                              ${CF.isDueWithin24h(t) ? '<div class="text-xs text-danger fw-600">Due &lt; 24h</div>' : ''}
                            </td>
                            <td>${CF.badge(t.status)}</td>
                          </tr>`
                          )
                          .join('')}
                      </tbody>
                    </table>`
                  : CF.emptyState('No Tasks Assigned', 'Tasks assigned by your administrator will appear here.')
              }
            </div>
          </div>

          <div class="flex" style="flex-direction:column;gap:18px;">
            <div class="card">
              <div class="card-header">
                <div class="card-title">My Task Progress</div>
              </div>
              <div class="card-body">
                <div class="chart-box" style="height:220px;"><canvas id="chart-emp-tasks"></canvas></div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div class="card-title">Recent Alerts</div>
                <button type="button" class="btn btn-soft btn-sm" data-nav="notifications">View all</button>
              </div>
              <div>
                ${
                  recentNotifications.length
                    ? recentNotifications
                        .slice(0, 4)
                        .map(
                          (n) => `
                        <div class="notif-item ${n.isRead ? '' : 'unread'}" style="padding:12px 16px;">
                          <div class="notif-icon ${notifIconClass(n.type)}" style="width:34px;height:34px;">${notifIconSvg(n.type)}</div>
                          <div style="min-width:0;flex:1;">
                            <div class="fw-600 text-sm">${CF.escapeHtml(n.title)}</div>
                            <div class="text-xs text-secondary">${CF.escapeHtml(n.message)}</div>
                          </div>
                        </div>`
                        )
                        .join('')
                    : CF.emptyState('No Notifications', 'You are all caught up.')
                }
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    CF.charts.renderTaskStatusChart('chart-emp-tasks', charts.tasksByStatus);

    container.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => CF.navigate(btn.getAttribute('data-nav')));
    });
  }

  CF.pages.dashboard = {
    title: 'Dashboard',
    subtitle: () => (CF.user?.role === 'admin' ? 'Company-wide overview & analytics' : 'Your personal workspace overview'),
    async render(container) {
      container.innerHTML = CF.loader('Loading dashboard...');
      if (CF.user.role === 'admin') {
        await renderAdminDashboard(container);
      } else {
        await renderEmployeeDashboard(container);
      }
    }
  };
})(window.CF);
