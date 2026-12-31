/* ==========================================================================
   CRM (Client Management) Page
   ========================================================================== */

window.CF = window.CF || {};
CF.pages = CF.pages || {};

(function (CF) {
  const STATUSES = ['Lead', 'Negotiation', 'Active', 'Completed', 'Inactive'];
  let state = { search: '', status: '', clients: [], employees: [] };

  function openClientModal(client, onSaved) {
    const isEdit = Boolean(client);
    const empOptions = state.employees
      .map(
        (e) =>
          `<option value="${e._id}" ${String(client?.assignedTo?._id || client?.assignedTo || '') === String(e._id) ? 'selected' : ''}>
            ${CF.escapeHtml(e.name)} (${CF.escapeHtml(e.employeeId)})
          </option>`
      )
      .join('');

    CF.openModal({
      title: isEdit ? 'Edit Client' : 'Add New Client',
      size: 'lg',
      bodyHtml: `
        <div id="client-form-error" class="form-error hidden"></div>
        <form id="client-form" class="form-grid" novalidate>
          <div class="form-group">
            <label class="form-label">Client Name <span class="req">*</span></label>
            <input class="form-control" name="name" value="${CF.escapeHtml(client?.name || '')}" placeholder="e.g. Sarah Jenkins" required />
          </div>
          <div class="form-group">
            <label class="form-label">Company <span class="req">*</span></label>
            <input class="form-control" name="company" value="${CF.escapeHtml(client?.company || '')}" placeholder="e.g. Apex Retail Group" required />
          </div>
          <div class="form-group">
            <label class="form-label">Email <span class="req">*</span></label>
            <input class="form-control" type="email" name="email" value="${CF.escapeHtml(client?.email || '')}" placeholder="client@company.com" required />
          </div>
          <div class="form-group">
            <label class="form-label">Phone <span class="req">*</span></label>
            <input class="form-control" name="phone" value="${CF.escapeHtml(client?.phone || '')}" placeholder="+1 555-0100" required />
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="form-control" name="status">
              ${STATUSES.map((s) => `<option value="${s}" ${(client?.status || 'Lead') === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Follow-up Date</label>
            <input class="form-control" type="date" name="followUpDate" value="${CF.toDateInputValue(client?.followUpDate)}" />
          </div>
          <div class="form-group full">
            <label class="form-label">Assigned Employee</label>
            <select class="form-control" name="assignedTo">
              <option value="">— Unassigned —</option>
              ${empOptions}
            </select>
          </div>
          <div class="form-group full">
            <label class="form-label">Project Details &amp; Notes</label>
            <textarea class="form-control" name="projectDetails" placeholder="Outline scope, goals, or requirements...">${CF.escapeHtml(client?.projectDetails || '')}</textarea>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary" data-modal-close>Cancel</button>
        <button type="button" class="btn btn-primary" id="save-client-btn">${isEdit ? 'Save Changes' : 'Create Client'}</button>
      `,
      onMount(overlay, close) {
        const form = overlay.querySelector('#client-form');
        const errBox = overlay.querySelector('#client-form-error');
        const saveBtn = overlay.querySelector('#save-client-btn');

        saveBtn.addEventListener('click', async () => {
          errBox.classList.add('hidden');
          const fd = new FormData(form);
          const payload = Object.fromEntries(fd.entries());

          if (!payload.name.trim() || !payload.company.trim() || !payload.email.trim() || !payload.phone.trim()) {
            errBox.textContent = 'Name, company, email, and phone are required.';
            errBox.classList.remove('hidden');
            return;
          }

          saveBtn.disabled = true;
          try {
            if (isEdit) {
              await CF.api.put(`/api/clients/${client._id}`, payload);
              CF.toast('Client updated successfully.', 'success');
            } else {
              await CF.api.post('/api/clients', payload);
              CF.toast('Client created successfully.', 'success');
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

  function openClientDetailModal(client) {
    CF.openModal({
      title: client.company,
      bodyHtml: `
        <div class="payslip-meta-grid">
          <div class="payslip-meta-row"><span>Contact</span><strong>${CF.escapeHtml(client.name)}</strong></div>
          <div class="payslip-meta-row"><span>Status</span>${CF.badge(client.status)}</div>
          <div class="payslip-meta-row"><span>Email</span><strong>${CF.escapeHtml(client.email)}</strong></div>
          <div class="payslip-meta-row"><span>Phone</span><strong>${CF.escapeHtml(client.phone)}</strong></div>
          <div class="payslip-meta-row"><span>Follow-up</span><strong>${CF.formatDate(client.followUpDate)}</strong></div>
          <div class="payslip-meta-row"><span>Assigned To</span><strong>${CF.escapeHtml(client.assignedTo?.name || 'Unassigned')}</strong></div>
        </div>
        <div class="form-group">
          <label class="form-label">Project Details</label>
          <div class="card" style="padding:14px;background:var(--bg-subtle);font-size:13.5px;white-space:pre-wrap;">${CF.escapeHtml(client.projectDetails || 'No project details provided yet.')}</div>
        </div>
      `,
      footerHtml: `<button type="button" class="btn btn-primary" data-modal-close>Close</button>`
    });
  }

  function renderTable(container, isAdmin) {
    const body = container.querySelector('#crm-table-body');
    if (!body) return;

    if (!state.clients.length) {
      body.innerHTML = CF.emptyState(
        'No Clients Found',
        isAdmin ? 'Add your first client or adjust your search filters.' : 'No clients are currently assigned to you.'
      );
      return;
    }

    body.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Client / Company</th>
              <th>Contact</th>
              <th>Status</th>
              <th>Follow-up</th>
              <th>Assigned To</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${state.clients
              .map(
                (c) => `
              <tr>
                <td>
                  <div class="fw-600">${CF.escapeHtml(c.company)}</div>
                  <div class="text-xs text-muted">${CF.escapeHtml(c.name)}</div>
                </td>
                <td>
                  <div class="text-sm">${CF.escapeHtml(c.email)}</div>
                  <div class="text-xs text-muted">${CF.escapeHtml(c.phone)}</div>
                </td>
                <td>${CF.badge(c.status)}</td>
                <td>${CF.formatDate(c.followUpDate)}</td>
                <td>${c.assignedTo ? `<span class="fw-500">${CF.escapeHtml(c.assignedTo.name)}</span>` : '<span class="text-muted">Unassigned</span>'}</td>
                <td>
                  <div class="row-actions" style="justify-content:flex-end;">
                    <button type="button" class="btn btn-secondary btn-icon" title="View Details" data-view="${c._id}">${CF.icon('eye')}</button>
                    ${
                      isAdmin
                        ? `<button type="button" class="btn btn-soft btn-icon" title="Edit Client" data-edit="${c._id}">${CF.icon('edit')}</button>
                           <button type="button" class="btn btn-secondary btn-icon text-danger" title="Delete Client" data-del="${c._id}">${CF.icon('trash')}</button>`
                        : ''
                    }
                  </div>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    body.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const client = state.clients.find((c) => c._id === btn.getAttribute('data-view'));
        if (client) openClientDetailModal(client);
      });
    });

    body.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const client = state.clients.find((c) => c._id === btn.getAttribute('data-edit'));
        if (client) openClientModal(client, () => loadClients(container, isAdmin));
      });
    });

    body.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const client = state.clients.find((c) => c._id === btn.getAttribute('data-del'));
        if (!client) return;
        const ok = await CF.confirmModal({
          title: 'Delete Client',
          message: `Are you sure you want to permanently delete "${client.company}"?`
        });
        if (!ok) return;
        try {
          await CF.api.del(`/api/clients/${client._id}`);
          CF.toast('Client deleted.', 'success');
          loadClients(container, isAdmin);
        } catch (err) {
          CF.toast(err.message, 'error');
        }
      });
    });
  }

  async function loadClients(container, isAdmin) {
    const res = await CF.api.get('/api/clients', {
      search: state.search,
      status: state.status
    });
    state.clients = res.data || [];
    const countEl = container.querySelector('#crm-count');
    if (countEl) countEl.textContent = `${state.clients.length} client(s)`;
    renderTable(container, isAdmin);
  }

  CF.pages.crm = {
    title: 'CRM – Clients',
    subtitle: () => (CF.user?.role === 'admin' ? 'Manage leads, active clients & follow-ups' : 'Clients assigned to you'),
    async render(container) {
      const isAdmin = CF.user.role === 'admin';
      state = { search: '', status: '', clients: [], employees: [] };

      if (isAdmin) {
        const empRes = await CF.api.get('/api/employees');
        state.employees = empRes.data || [];
      }

      container.innerHTML = `
        <div class="view-enter">
          <div class="section-header">
            <div class="toolbar" style="flex:1;">
              <div class="search-box">
                ${CF.icon('search')}
                <input type="text" id="crm-search" placeholder="Search name, company, email..." />
              </div>
              <select class="filter-select" id="crm-status-filter">
                <option value="">All Statuses</option>
                ${STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}
              </select>
              <span id="crm-count" class="text-sm text-muted fw-500"></span>
            </div>
            ${
              isAdmin
                ? `<button type="button" class="btn btn-primary" id="add-client-btn">${CF.icon('plus')} Add Client</button>`
                : ''
            }
          </div>

          <div class="card">
            <div id="crm-table-body">${CF.loader('Loading clients...')}</div>
          </div>
        </div>
      `;

      const onSearch = CF.debounce((val) => {
        state.search = val;
        loadClients(container, isAdmin);
      });

      container.querySelector('#crm-search').addEventListener('input', (e) => onSearch(e.target.value));
      container.querySelector('#crm-status-filter').addEventListener('change', (e) => {
        state.status = e.target.value;
        loadClients(container, isAdmin);
      });

      const addBtn = container.querySelector('#add-client-btn');
      if (addBtn) {
        addBtn.addEventListener('click', () => openClientModal(null, () => loadClients(container, isAdmin)));
      }

      await loadClients(container, isAdmin);
    }
  };
})(window.CF);
