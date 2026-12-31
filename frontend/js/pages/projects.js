/* ==========================================================================
   Projects Page (Linked to CRM Clients)
   ========================================================================== */

window.CF = window.CF || {};
CF.pages = CF.pages || {};

(function (CF) {
  const STATUSES = ['Planning', 'In Progress', 'On Hold', 'Completed', 'Cancelled'];
  const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];
  let state = { search: '', status: '', client: '', projects: [], clients: [], employees: [] };

  function openProjectModal(project, onSaved) {
    const isEdit = Boolean(project);
    const assignedIds = (project?.assignedEmployees || []).map((e) => String(e._id || e));

    CF.openModal({
      title: isEdit ? `Edit Project (${project.code})` : 'Create New Project',
      size: 'lg',
      bodyHtml: `
        <div id="proj-form-error" class="form-error hidden"></div>
        <form id="proj-form" class="form-grid" novalidate>
          <div class="form-group full">
            <label class="form-label">Project Name <span class="req">*</span></label>
            <input class="form-control" name="name" value="${CF.escapeHtml(project?.name || '')}" placeholder="e.g. Cloud ERP Rollout" required />
          </div>
          <div class="form-group">
            <label class="form-label">Linked Client <span class="req">*</span></label>
            <select class="form-control" name="client" required>
              <option value="">— Select Client —</option>
              ${state.clients
                .map(
                  (c) =>
                    `<option value="${c._id}" ${String(project?.client?._id || project?.client || '') === String(c._id) ? 'selected' : ''}>
                      ${CF.escapeHtml(c.company)} (${CF.escapeHtml(c.name)})
                    </option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="form-control" name="status">
              ${STATUSES.map((s) => `<option value="${s}" ${(project?.status || 'Planning') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Start Date <span class="req">*</span></label>
            <input class="form-control" type="date" name="startDate" value="${CF.toDateInputValue(project?.startDate) || CF.todayYMD()}" required />
          </div>
          <div class="form-group">
            <label class="form-label">Target End Date</label>
            <input class="form-control" type="date" name="endDate" value="${CF.toDateInputValue(project?.endDate)}" />
          </div>
          <div class="form-group">
            <label class="form-label">Priority</label>
            <select class="form-control" name="priority">
              ${PRIORITIES.map((p) => `<option value="${p}" ${(project?.priority || 'Medium') === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Budget ($)</label>
            <input class="form-control" type="number" min="0" step="0.01" name="budget" value="${project?.budget ?? 0}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Progress (%): <strong id="proj-progress-val">${project?.progress ?? 0}%</strong></label>
            <input type="range" min="0" max="100" step="5" name="progress" value="${project?.progress ?? 0}" id="proj-progress-range" style="accent-color:var(--primary);" />
          </div>
          <div class="form-group full">
            <label class="form-label">Assigned Employees</label>
            <div class="flex flex-wrap gap-2" style="padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-subtle);max-height:110px;overflow-y:auto;">
              ${
                state.employees.length
                  ? state.employees
                      .map(
                        (e) => `
                      <label class="flex items-center gap-2 text-sm" style="background:#fff;border:1px solid var(--border);padding:5px 10px;border-radius:6px;cursor:pointer;">
                        <input type="checkbox" name="assignedEmployees" value="${e._id}" ${assignedIds.includes(String(e._id)) ? 'checked' : ''} />
                        ${CF.escapeHtml(e.name)}
                      </label>`
                      )
                      .join('')
                  : '<span class="text-xs text-muted">No employees available.</span>'
              }
            </div>
          </div>
          <div class="form-group full">
            <label class="form-label">Description</label>
            <textarea class="form-control" name="description" placeholder="Key deliverables and milestones...">${CF.escapeHtml(project?.description || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-proj-btn">${isEdit ? 'Save Changes' : 'Create Project'}</button>
      `,
      onMount(overlay, close) {
        const range = overlay.querySelector('#proj-progress-range');
        const rangeVal = overlay.querySelector('#proj-progress-val');
        range.addEventListener('input', () => {
          rangeVal.textContent = `${range.value}%`;
        });

        const form = overlay.querySelector('#proj-form');
        const errBox = overlay.querySelector('#proj-form-error');
        const saveBtn = overlay.querySelector('#save-proj-btn');

        saveBtn.addEventListener('click', async () => {
          errBox.classList.add('hidden');
          const fd = new FormData(form);
          const payload = {
            name: fd.get('name').trim(),
            client: fd.get('client'),
            status: fd.get('status'),
            priority: fd.get('priority'),
            startDate: fd.get('startDate'),
            endDate: fd.get('endDate') || null,
            budget: Number(fd.get('budget')) || 0,
            progress: Number(fd.get('progress')) || 0,
            description: fd.get('description').trim(),
            assignedEmployees: fd.getAll('assignedEmployees')
          };

          if (!payload.name || !payload.client || !payload.startDate) {
            errBox.textContent = 'Project name, linked client, and start date are required.';
            errBox.classList.remove('hidden');
            return;
          }

          saveBtn.disabled = true;
          try {
            if (isEdit) {
              await CF.api.put(`/api/projects/${project._id}`, payload);
              CF.toast('Project updated.', 'success');
            } else {
              await CF.api.post('/api/projects', payload);
              CF.toast('Project created.', 'success');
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
    const body = container.querySelector('#proj-table-body');
    if (!body) return;

    if (!state.projects.length) {
      body.innerHTML = CF.emptyState(
        'No Projects Found',
        isAdmin ? 'Create a project and link it to a client to start tracking delivery.' : 'No projects are currently assigned to you.'
      );
      return;
    }

    body.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Project</th>
              <th>Client</th>
              <th>Status</th>
              <th>Progress</th>
              <th>Timeline</th>
              <th>Tasks</th>
              ${isAdmin ? '<th class="text-right">Actions</th>' : ''}
            </tr>
          </thead>
          <tbody>
            ${state.projects
              .map(
                (p) => `
              <tr>
                <td>
                  <div class="fw-600">${CF.escapeHtml(p.name)}</div>
                  <div class="text-xs text-muted">${CF.escapeHtml(p.code)} &middot; ${CF.badge(p.priority)}</div>
                </td>
                <td>
                  <div class="fw-500">${CF.escapeHtml(p.client?.company || '—')}</div>
                  <div class="text-xs text-muted">${CF.escapeHtml(p.client?.name || '')}</div>
                </td>
                <td>${CF.badge(p.status)}</td>
                <td style="min-width:130px;">
                  <div class="flex justify-between text-xs mb-2" style="margin-bottom:4px;">
                    <span class="text-muted">Completion</span>
                    <strong>${p.progress || 0}%</strong>
                  </div>
                  <div class="progress-bar"><div class="progress-fill" style="width:${p.progress || 0}%;"></div></div>
                </td>
                <td>
                  <div class="text-xs">${CF.formatDate(p.startDate)}</div>
                  <div class="text-xs text-muted">to ${CF.formatDate(p.endDate)}</div>
                </td>
                <td>
                  <span class="badge badge-blue no-dot">${p.taskStats?.completed || 0} / ${p.taskStats?.total || 0}</span>
                </td>
                ${
                  isAdmin
                    ? `<td>
                        <div class="row-actions" style="justify-content:flex-end;">
                          <button type="button" class="btn btn-soft btn-icon" title="Edit Project" data-edit="${p._id}">${CF.icon('edit')}</button>
                          <button type="button" class="btn btn-secondary btn-icon text-danger" title="Delete Project" data-del="${p._id}">${CF.icon('trash')}</button>
                        </div>
                      </td>`
                    : ''
                }
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    body.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const proj = state.projects.find((p) => p._id === btn.getAttribute('data-edit'));
        if (proj) openProjectModal(proj, () => loadProjects(container, isAdmin));
      });
    });

    body.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const proj = state.projects.find((p) => p._id === btn.getAttribute('data-del'));
        if (!proj) return;
        const ok = await CF.confirmModal({
          title: 'Delete Project',
          message: `Delete project "${proj.name}" (${proj.code})? Linked tasks will remain unassigned to a project.`
        });
        if (!ok) return;
        try {
          await CF.api.del(`/api/projects/${proj._id}`);
          CF.toast('Project deleted.', 'success');
          loadProjects(container, isAdmin);
        } catch (err) {
          CF.toast(err.message, 'error');
        }
      });
    });
  }

  async function loadProjects(container, isAdmin) {
    const res = await CF.api.get('/api/projects', {
      search: state.search,
      status: state.status,
      client: state.client
    });
    state.projects = res.data || [];
    const countEl = container.querySelector('#proj-count');
    if (countEl) countEl.textContent = `${state.projects.length} project(s)`;
    renderTable(container, isAdmin);
  }

  CF.pages.projects = {
    title: 'Projects',
    subtitle: () => (CF.user?.role === 'admin' ? 'Track client-linked projects, budgets & delivery status' : 'Projects you are involved in'),
    async render(container) {
      const isAdmin = CF.user.role === 'admin';
      state = { search: '', status: '', client: '', projects: [], clients: [], employees: [] };

      if (isAdmin) {
        const [cliRes, empRes] = await Promise.all([CF.api.get('/api/clients'), CF.api.get('/api/employees')]);
        state.clients = cliRes.data || [];
        state.employees = empRes.data || [];
      }

      container.innerHTML = `
        <div class="view-enter">
          <div class="section-header">
            <div class="toolbar" style="flex:1;">
              <div class="search-box">
                ${CF.icon('search')}
                <input type="text" id="proj-search" placeholder="Search project name or code..." />
              </div>
              <select class="filter-select" id="proj-status-filter">
                <option value="">All Statuses</option>
                ${STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}
              </select>
              ${
                isAdmin && state.clients.length
                  ? `<select class="filter-select" id="proj-client-filter">
                      <option value="">All Clients</option>
                      ${state.clients.map((c) => `<option value="${c._id}">${CF.escapeHtml(c.company)}</option>`).join('')}
                    </select>`
                  : ''
              }
              <span id="proj-count" class="text-sm text-muted fw-500"></span>
            </div>
            ${
              isAdmin
                ? `<button type="button" class="btn btn-primary" id="add-proj-btn">${CF.icon('plus')} New Project</button>`
                : ''
            }
          </div>

          <div class="card">
            <div id="proj-table-body">${CF.loader('Loading projects...')}</div>
          </div>
        </div>
      `;

      const onSearch = CF.debounce((val) => {
        state.search = val;
        loadProjects(container, isAdmin);
      });

      container.querySelector('#proj-search').addEventListener('input', (e) => onSearch(e.target.value));
      container.querySelector('#proj-status-filter').addEventListener('change', (e) => {
        state.status = e.target.value;
        loadProjects(container, isAdmin);
      });
      const clientFilter = container.querySelector('#proj-client-filter');
      if (clientFilter) {
        clientFilter.addEventListener('change', (e) => {
          state.client = e.target.value;
          loadProjects(container, isAdmin);
        });
      }

      const addBtn = container.querySelector('#add-proj-btn');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          if (!state.clients.length) {
            CF.toast('Please add a client in CRM before creating a project.', 'warning');
            return;
          }
          openProjectModal(null, () => loadProjects(container, isAdmin));
        });
      }

      await loadProjects(container, isAdmin);
    }
  };
})(window.CF);
