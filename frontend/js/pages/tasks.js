/* ==========================================================================
   Tasks Page (Admin assigns tasks; Employees update task status)
   ========================================================================== */

window.CF = window.CF || {};
CF.pages = CF.pages || {};

(function (CF) {
  const STATUSES = ['Pending', 'In Progress', 'Completed'];
  const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
  let state = { search: '', status: '', priority: '', tasks: [], employees: [], projects: [] };

  function openTaskModal(task, onSaved) {
    const isEdit = Boolean(task);
    const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

    CF.openModal({
      title: isEdit ? 'Edit Task' : 'Create & Assign Task',
      size: 'lg',
      bodyHtml: `
        <div id="task-err" class="form-error hidden"></div>
        <form id="task-form" class="form-grid" novalidate>
          <div class="form-group full">
            <label class="form-label">Task Title <span class="req">*</span></label>
            <input class="form-control" name="title" value="${CF.escapeHtml(task?.title || '')}" placeholder="e.g. Finalize Q1 API security audit" required />
          </div>
          <div class="form-group">
            <label class="form-label">Assign To <span class="req">*</span></label>
            <select class="form-control" name="assignedTo" required>
              <option value="">— Select Employee —</option>
              ${state.employees
                .map(
                  (e) =>
                    `<option value="${e._id}" ${String(task?.assignedTo?._id || task?.assignedTo || '') === String(e._id) ? 'selected' : ''}>
                      ${CF.escapeHtml(e.name)} (${CF.escapeHtml(e.employeeId)})
                    </option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Linked Project</label>
            <select class="form-control" name="project">
              <option value="">— No Project —</option>
              ${state.projects
                .map(
                  (p) =>
                    `<option value="${p._id}" ${String(task?.project?._id || task?.project || '') === String(p._id) ? 'selected' : ''}>
                      ${CF.escapeHtml(p.code)} – ${CF.escapeHtml(p.name)}
                    </option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Priority</label>
            <select class="form-control" name="priority">
              ${PRIORITIES.map((p) => `<option value="${p}" ${(task?.priority || 'Medium') === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Deadline <span class="req">*</span></label>
            <input class="form-control" type="datetime-local" name="deadline" value="${CF.toDateTimeLocalValue(task?.deadline || tomorrow)}" required />
          </div>
          <div class="form-group full">
            <label class="form-label">Status</label>
            <select class="form-control" name="status">
              ${STATUSES.map((s) => `<option value="${s}" ${(task?.status || 'Pending') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label">Description</label>
            <textarea class="form-control" name="description" placeholder="Include acceptance criteria, links, or expectations...">${CF.escapeHtml(task?.description || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-task-btn">${isEdit ? 'Save Changes' : 'Assign Task'}</button>
      `,
      onMount(overlay, close) {
        const saveBtn = overlay.querySelector('#save-task-btn');
        const errBox = overlay.querySelector('#task-err');

        saveBtn.addEventListener('click', async () => {
          errBox.classList.add('hidden');
          const fd = new FormData(overlay.querySelector('#task-form'));
          const payload = Object.fromEntries(fd.entries());
          if (!payload.project) delete payload.project;

          if (!payload.title.trim() || !payload.assignedTo || !payload.deadline) {
            errBox.textContent = 'Title, assignee, and deadline are required.';
            errBox.classList.remove('hidden');
            return;
          }

          saveBtn.disabled = true;
          try {
            if (isEdit) {
              await CF.api.put(`/api/tasks/${task._id}`, payload);
              CF.toast('Task updated.', 'success');
            } else {
              await CF.api.post('/api/tasks', payload);
              CF.toast('Task assigned & notification sent.', 'success');
            }
            close();
            onSaved();
          } catch (err) {
            errBox.textContent = err.message;
            errBox.classList.remove('hidden');
            saveBtn.disabled = false;
          }
        });
      }
    });
  }

  function renderTable(container, isAdmin) {
    const body = container.querySelector('#tasks-table-body');
    if (!body) return;

    if (!state.tasks.length) {
      body.innerHTML = CF.emptyState(
        'No Tasks Found',
        isAdmin ? 'Create a task to assign work and track deadlines.' : 'You have no tasks matching these filters.'
      );
      return;
    }

    body.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Task</th>
              ${isAdmin ? '<th>Assignee</th>' : ''}
              <th>Priority</th>
              <th>Deadline</th>
              <th>Status</th>
              ${isAdmin ? '<th class="text-right">Actions</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${state.tasks
              .map((t) => {
                const overdue = CF.isOverdue(t);
                const dueSoon = CF.isDueWithin24h(t);
                return `
                <tr>
                  <td>
                    <div class="fw-600">${CF.escapeHtml(t.title)}</div>
                    <div class="text-xs text-muted">${CF.escapeHtml(t.project ? `${t.project.code} – ${t.project.name}` : 'General')}</div>
                    ${t.description ? `<div class="text-xs text-secondary mt-1" style="max-width:340px;">${CF.escapeHtml(t.description)}</div>` : ''}
                  </td>
                  ${isAdmin ? `<td><div class="fw-500">${CF.escapeHtml(t.assignedTo?.name || '—')}</div><div class="text-xs text-muted">${CF.escapeHtml(t.assignedTo?.employeeId || '')}</div></td>` : ''}
                  <td>${CF.badge(t.priority)}</td>
                  <td>
                    <div class="${overdue ? 'text-danger fw-700' : dueSoon ? 'fw-700' : ''}">${CF.formatDate(t.deadline)}</div>
                    ${overdue ? '<span class="badge badge-red no-dot" style="font-size:10px;padding:1px 7px;margin-top:3px;">Overdue</span>' : dueSoon ? '<span class="badge badge-amber no-dot" style="font-size:10px;padding:1px 7px;margin-top:3px;">Due &lt; 24h</span>' : ''}
                  </td>
                  <td>
                    <select class="filter-select" style="padding:5px 24px 5px 9px;font-size:12.5px;" data-status-select="${t._id}">
                      ${STATUSES.map((s) => `<option value="${s}" ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                    </select>
                  </td>
                  ${
                    isAdmin
                      ? `<td>
                          <div class="row-actions" style="justify-content:flex-end;">
                            <button type="button" class="btn btn-soft btn-icon" title="Edit Task" data-edit="${t._id}">${CF.icon('edit')}</button>
                            <button type="button" class="btn btn-secondary btn-icon text-danger" title="Delete Task" data-del="${t._id}">${CF.icon('trash')}</button>
                          </div>
                        </td>`
                      : ''
                  }
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    body.querySelectorAll('[data-status-select]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const id = sel.getAttribute('data-status-select');
        try {
          await CF.api.patch(`/api/tasks/${id}/status`, { status: sel.value });
          CF.toast(`Task status updated to ${sel.value}.`, 'success');
          loadTasks(container, isAdmin);
        } catch (err) {
          CF.toast(err.message, 'error');
          loadTasks(container, isAdmin);
        }
      });
    });

    body.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const task = state.tasks.find((x) => x._id === btn.getAttribute('data-edit'));
        if (task) openTaskModal(task, () => loadTasks(container, isAdmin));
      });
    });

    body.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const task = state.tasks.find((x) => x._id === btn.getAttribute('data-del'));
        if (!task) return;
        const ok = await CF.confirmModal({ title: 'Delete Task', message: `Delete "${task.title}"?` });
        if (!ok) return;
        try {
          await CF.api.del(`/api/tasks/${task._id}`);
          CF.toast('Task deleted.', 'success');
          loadTasks(container, isAdmin);
        } catch (err) {
          CF.toast(err.message, 'error');
        }
      });
    });
  }

  async function loadTasks(container, isAdmin) {
    const res = await CF.api.get('/api/tasks', {
      search: state.search,
      status: state.status,
      priority: state.priority
    });
    state.tasks = res.data || [];
    const countEl = container.querySelector('#tasks-count');
    if (countEl) countEl.textContent = `${state.tasks.length} task(s)`;
    renderTable(container, isAdmin);
    CF.refreshUnreadCount();
  }

  CF.pages.tasks = {
    title: 'Tasks',
    subtitle: () => (CF.user?.role === 'admin' ? 'Assign tasks, set deadlines & track completion' : 'Your assigned tasks — update progress status anytime'),
    async render(container) {
      const isAdmin = CF.user.role === 'admin';
      state = { search: '', status: '', priority: '', tasks: [], employees: [], projects: [] };

      if (isAdmin) {
        const [empRes, projRes] = await Promise.all([CF.api.get('/api/employees'), CF.api.get('/api/projects')]);
        state.employees = empRes.data || [];
        state.projects = projRes.data || [];
      }

      container.innerHTML = `
        <div class="view-enter">
          <div class="section-header">
            <div class="toolbar" style="flex:1;">
              <div class="search-box">
                ${CF.icon('search')}
                <input type="text" id="tasks-search" placeholder="Search task title or description..." />
              </div>
              <select class="filter-select" id="tasks-status-filter">
                <option value="">All Statuses</option>
                ${STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}
              </select>
              <select class="filter-select" id="tasks-priority-filter">
                <option value="">All Priorities</option>
                ${PRIORITIES.map((p) => `<option value="${p}">${p}</option>`).join('')}
              </select>
              <span id="tasks-count" class="text-sm text-muted fw-500"></span>
            </div>
            ${
              isAdmin
                ? `<button type="button" class="btn btn-primary" id="add-task-btn">${CF.icon('plus')} Assign Task</button>`
                : ''
            }
          </div>

          <div class="card">
            <div id="tasks-table-body">${CF.loader('Loading tasks...')}</div>
          </div>
        </div>
      `;

      const onSearch = CF.debounce((val) => { state.search = val; loadTasks(container, isAdmin); });
      container.querySelector('#tasks-search').addEventListener('input', (e) => onSearch(e.target.value));
      container.querySelector('#tasks-status-filter').addEventListener('change', (e) => { state.status = e.target.value; loadTasks(container, isAdmin); });
      container.querySelector('#tasks-priority-filter').addEventListener('change', (e) => { state.priority = e.target.value; loadTasks(container, isAdmin); });

      const addBtn = container.querySelector('#add-task-btn');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          if (!state.employees.length) {
            CF.toast('Create an employee account in EMS before assigning tasks.', 'warning');
            return;
          }
          openTaskModal(null, () => loadTasks(container, isAdmin));
        });
      }

      await loadTasks(container, isAdmin);
    }
  };
})(window.CF);
