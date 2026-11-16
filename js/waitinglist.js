/**
 * Waiting List Module for Pixeline Library POS
 * Manages prospective applicants waiting for seat availability.
 */

let waitingModalInstance = null;

const WaitingListModule = {

  init() {
    const el = document.getElementById('waitingModal');
    if (el) waitingModalInstance = new bootstrap.Modal(el);

    this.renderTable();
    this.setupEventListeners();
  },

  setupEventListeners() {
    const triggerBtn = document.getElementById('btn-add-waiting-trigger');
    if (triggerBtn) {
      triggerBtn.addEventListener('click', () => this.openAddModal());
    }

    const form = document.getElementById('waiting-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSave();
      });
    }
  },

  renderTable() {
    const tbody = document.getElementById('waiting-tbody');
    if (!tbody) return;

    tbody.innerHTML = '';
    const list = DataManager.getWaitingList();

    if (list.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted fs-7">
            <i class="bi bi-clock-history fs-2 d-block mb-1 text-secondary"></i>
            Waiting list is empty. No candidates currently waiting for seats.
          </td>
        </tr>
      `;
      return;
    }

    list.forEach((item, index) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="ps-3 fw-bold">${index + 1}</td>
        <td class="fw-semibold">${item.name}</td>
        <td>
          <a href="tel:${item.contact}" class="text-decoration-none text-body">
            <i class="bi bi-telephone text-muted me-1"></i>${item.contact}
          </a>
        </td>
        <td><span class="badge bg-secondary-subtle text-secondary border">${item.preferredShift || 'Any Shift'}</span></td>
        <td class="fs-8 text-muted">${item.dateAdded || '-'}</td>
        <td class="fs-8 text-muted">${item.notes || '-'}</td>
        <td class="text-end pe-3">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-success btn-wait-convert" data-id="${item.id}" title="Allocate Seat / Convert to Member">
              <i class="bi bi-person-check-fill me-1"></i>Allocate Seat
            </button>
            <button class="btn btn-outline-secondary btn-wait-edit" data-id="${item.id}" title="Edit Entry">
              <i class="bi bi-pencil"></i>
            </button>
            <button class="btn btn-outline-danger btn-wait-delete" data-id="${item.id}" title="Remove Entry">
              <i class="bi bi-trash"></i>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    tbody.querySelectorAll('.btn-wait-convert').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        this.convertToMember(id);
      });
    });

    tbody.querySelectorAll('.btn-wait-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        this.openEditModal(id);
      });
    });

    tbody.querySelectorAll('.btn-wait-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        showConfirmModal('Remove from Waiting List?', 'Are you sure?', 'Remove', () => {
          DataManager.deleteWaitingItem(id);
          showToast('Entry removed from waiting list', 'info');
          this.renderTable();
          DashboardModule.init();
        });
      });
    });
  },

  openAddModal() {
    document.getElementById('waitingModalLabel').textContent = 'Add To Waiting List';
    document.getElementById('waiting-form').reset();
    document.getElementById('waiting-id-hidden').value = '';
    waitingModalInstance.show();
  },

  openEditModal(id) {
    const item = DataManager.getWaitingList().find(w => w.id === id);
    if (!item) return;

    document.getElementById('waitingModalLabel').textContent = 'Edit Waiting Candidate';
    document.getElementById('waiting-id-hidden').value = item.id;
    document.getElementById('waiting-name-input').value = item.name;
    document.getElementById('waiting-contact-input').value = item.contact;
    document.getElementById('waiting-shift-input').value = item.preferredShift || '';
    document.getElementById('waiting-notes-input').value = item.notes || '';

    waitingModalInstance.show();
  },

  handleSave() {
    const id = document.getElementById('waiting-id-hidden').value;
    const name = document.getElementById('waiting-name-input').value.trim();
    const contact = document.getElementById('waiting-contact-input').value.trim();
    const preferredShift = document.getElementById('waiting-shift-input').value.trim();
    const notes = document.getElementById('waiting-notes-input').value.trim();

    DataManager.upsertWaitingItem({
      id: id || undefined,
      name,
      contact,
      preferredShift,
      notes
    });

    waitingModalInstance.hide();
    showToast('Saved to waiting list!', 'success');
    this.renderTable();
    DashboardModule.init();
  },

  convertToMember(id) {
    const item = DataManager.getWaitingList().find(w => w.id === id);
    if (!item) return;

    // Switch to Members tab and open Add modal prefilled
    document.getElementById('tab-members-btn').click();
    MembersModule.openAddModal();

    // Fill form
    document.getElementById('mem-name-input').value = item.name;
    document.getElementById('mem-contact-input').value = item.contact;
    document.getElementById('mem-info-input').value = `Preferred Shift: ${item.preferredShift || 'N/A'}. ${item.notes || ''}`;

    // Remove from waiting list
    DataManager.deleteWaitingItem(id);
    this.renderTable();
    DashboardModule.init();

    showToast(`Applicant ${item.name} transferred to member creation form.`, 'info');
  }
};
