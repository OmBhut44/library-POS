/**
 * Dashboard Module for Pixeline Library POS
 * Renders statistical cards, warning tables, Chart.js collection trend, and zone occupancy.
 */

let collectionChartInstance = null;
let zoneChartInstance = null;
let currentDashFilter = 'all'; // 'all', 'expiring', 'expired'

const DashboardModule = {

  init() {
    this.renderStats();
    this.renderActionTable();
    this.renderCharts();
    this.setupEventListeners();
    this.refreshBackendSummary();
  },

  async refreshBackendSummary() {
    if (!LibraryApi.isAuthenticated()) return;
    try {
      const summary = await LibraryApi.dashboard();
      const set = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
      set('dash-stat-active', summary.books);
      set('dash-stat-expired', summary.overdue_loans);
      set('dash-stat-waiting', summary.active_reservations);
      set('dash-stat-seat-count', `${summary.available_copies} / ${summary.copies} Copies available`);
      set('sidebar-members-badge', summary.users);
    } catch (error) {
      // Local operational screens remain usable if the API is temporarily unavailable.
      console.warn('Could not load library dashboard data.', error);
    }
  },

  setupEventListeners() {
    const filterGroup = document.getElementById('dash-filter-btn-group');
    if (filterGroup) {
      filterGroup.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', (e) => {
          filterGroup.querySelectorAll('button').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          currentDashFilter = btn.getAttribute('data-filter');
          this.renderActionTable();
        });
      });
    }
  },

  renderStats() {
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const invoices = DataManager.getInvoices();
    const waitingList = DataManager.getWaitingList();
    const todayStr = formatDateISO(new Date());

    let activeCount = 0;
    let expiringCount = 0;
    let expiredCount = 0;

    members.forEach(m => {
      const info = getMemberStatusInfo(m.endingDate);
      if (info.status === 'active') activeCount++;
      else if (info.status === 'expiring') expiringCount++;
      else if (info.status === 'expired') expiredCount++;
    });

    // Today's Collection
    const todayRev = invoices
      .filter(inv => inv.date === todayStr)
      .reduce((sum, inv) => sum + (parseFloat(inv.amountPaid) || 0), 0);

    // Total seat capacity calculation as per Girls (80) & Boys (184) layout = 264 total capacity
    const totalCapacity = 264;
    const totalOccupied = members.length;
    const occupancyPct = Math.round((totalOccupied / totalCapacity) * 100);

    // Update DOM Stat values with smooth rolling number animation
    if (typeof animateCounter === 'function') {
      animateCounter(document.getElementById('dash-stat-active'), activeCount, 700);
      animateCounter(document.getElementById('dash-stat-expiring'), expiringCount, 700);
      animateCounter(document.getElementById('dash-stat-expired'), expiredCount, 700);
      animateCounter(document.getElementById('dash-stat-waiting'), waitingList.length, 700);
      animateCounter(document.getElementById('dash-stat-today-rev'), todayRev, 850, '₹');
      animateCounter(document.getElementById('dash-stat-occupancy'), occupancyPct, 750, '', '%');
    } else {
      document.getElementById('dash-stat-active').textContent = activeCount;
      document.getElementById('dash-stat-expiring').textContent = expiringCount;
      document.getElementById('dash-stat-expired').textContent = expiredCount;
      document.getElementById('dash-stat-waiting').textContent = waitingList.length;
      document.getElementById('dash-stat-today-rev').textContent = '₹' + todayRev.toLocaleString('en-IN');
      document.getElementById('dash-stat-occupancy').textContent = occupancyPct + '%';
    }
    document.getElementById('dash-stat-seat-count').textContent = `${totalOccupied} / ${totalCapacity} Seats`;

    // Sidebar Badges
    document.getElementById('sidebar-occupied-badge').textContent = `${totalOccupied}/${totalCapacity}`;
    document.getElementById('sidebar-members-badge').textContent = members.length;
    document.getElementById('sidebar-waiting-badge').textContent = waitingList.length;

    const lockers = DataManager.getLockers();
    const occupiedLockers = lockers.filter(l => l.status === 'occupied').length;
    const lBadge = document.getElementById('sidebar-lockers-badge');
    if (lBadge) lBadge.textContent = `${occupiedLockers}/50`;

    const passes = DataManager.getPasses();
    const activePasses = passes.filter(p => p.status === 'active' && new Date(p.validUntil) > new Date()).length;
    const pBadge = document.getElementById('sidebar-passes-badge');
    if (pBadge) pBadge.textContent = activePasses > 0 ? `${activePasses} Live` : '0';

    // Render alert banner if overdue or expiring
    const alertContainer = document.getElementById('dash-alert-banner');
    if (expiredCount > 0 || expiringCount > 0) {
      alertContainer.innerHTML = `
        <div class="alert alert-warning border-0 shadow-sm rounded-4 d-flex align-items-center justify-content-between p-3 mb-4">
          <div class="d-flex align-items-center gap-2">
            <i class="bi bi-exclamation-triangle-fill fs-4 text-warning"></i>
            <div>
              <strong class="d-block text-dark">Attention Needed!</strong>
              <span class="fs-8 text-secondary">You have <strong>${expiredCount} expired</strong> and <strong>${expiringCount} expiring soon</strong> member(s). Please send WhatsApp reminders or renew subscriptions.</span>
            </div>
          </div>
          <button class="btn btn-sm btn-dark px-3 fw-bold rounded-pill" onclick="document.getElementById('tab-members-btn').click();">
            View Members
          </button>
        </div>
      `;
    } else {
      alertContainer.innerHTML = '';
    }
  },

  renderActionTable() {
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');
    const tbody = document.getElementById('dash-action-tbody');
    tbody.innerHTML = '';

    const actionMembers = members.filter(m => {
      const info = getMemberStatusInfo(m.endingDate);
      if (currentDashFilter === 'expiring') return info.status === 'expiring';
      if (currentDashFilter === 'expired') return info.status === 'expired';
      return info.status === 'expiring' || info.status === 'expired';
    });

    if (actionMembers.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted fs-7">
            <i class="bi bi-check-circle-fill text-success fs-3 d-block mb-1"></i>
            No expiring or expired members found!
          </td>
        </tr>
      `;
      return;
    }

    actionMembers.forEach(m => {
      const info = getMemberStatusInfo(m.endingDate);
      const daysText = info.daysLeft < 0
        ? `<span class="badge bg-danger">Expired ${Math.abs(info.daysLeft)} days ago</span>`
        : `<span class="badge bg-warning text-dark">${info.daysLeft} day(s) left</span>`;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="ps-3 fw-bold text-primary">${m.seatNo}</td>
        <td class="fw-semibold">${m.name}</td>
        <td>
          <a href="tel:${m.contact}" class="text-decoration-none text-body">
            <i class="bi bi-telephone me-1 text-muted"></i>${m.contact}
          </a>
        </td>
        <td class="fs-8 text-muted">${m.endingDate}</td>
        <td>${daysText}</td>
        <td class="fw-bold ${m.feesLeft > 0 ? 'text-danger' : 'text-success'}">₹${m.feesLeft}</td>
        <td class="text-end pe-3">
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-success btn-dash-renew" data-id="${m.id}" title="Renew Subscription">
              <i class="bi bi-arrow-repeat me-1"></i>Renew
            </button>
            <button class="btn btn-outline-primary btn-dash-wa" data-id="${m.id}" title="Send WhatsApp Reminder">
              <i class="bi bi-whatsapp"></i>
            </button>
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    // Attach row button events
    tbody.querySelectorAll('.btn-dash-renew').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        MembersModule.openRenewModal(id);
      });
    });

    tbody.querySelectorAll('.btn-dash-wa').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        MembersModule.sendWhatsAppReminder(id);
      });
    });
  },

  renderCharts() {
    this.renderCollectionChart();
    this.renderZoneChart();
  },

  renderCollectionChart() {
    const ctx = document.getElementById('chart-collection');
    if (!ctx) return;

    // Destroy existing instance if re-rendering
    if (collectionChartInstance) {
      collectionChartInstance.destroy();
    }

    const invoices = DataManager.getInvoices();

    // Generate last 7 days dates
    const labels = [];
    const dataValues = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const isoStr = formatDateISO(d);

      // Short label format (e.g. "Sep 25")
      const labelStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      labels.push(labelStr);

      // Sum payments on this date
      const totalOnDay = invoices
        .filter(inv => inv.date === isoStr)
        .reduce((sum, inv) => sum + (parseFloat(inv.amountPaid) || 0), 0);

      dataValues.push(totalOnDay);
    }

    collectionChartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [{
          label: 'Collection (₹)',
          data: dataValues,
          backgroundColor: 'rgba(13, 110, 253, 0.7)',
          borderColor: '#0d6efd',
          borderWidth: 2,
          borderRadius: 8,
          hoverBackgroundColor: '#0d6efd'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => ` Collection: ₹${context.raw.toLocaleString('en-IN')}`
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (value) => '₹' + value
            },
            grid: { color: 'rgba(0,0,0,0.05)' }
          },
          x: {
            grid: { display: false }
          }
        }
      }
    });
  },

  renderZoneChart() {
    const ctx = document.getElementById('chart-zones');
    if (!ctx) return;

    if (zoneChartInstance) {
      zoneChartInstance.destroy();
    }

    const members = DataManager.getMembers();
    const zoneCounts = {
      girlsFixed: 0,
      girlsRot: 0,
      boysAB: 0,
      boysC: 0,
      boysD: 0,
      boysRot: 0
    };

    members.forEach(m => {
      const seat = (m.seatNo || '').toUpperCase();
      if (seat.startsWith('G-A') || seat.startsWith('G-B') || seat.startsWith('GA') || seat.startsWith('GB')) {
        zoneCounts.girlsFixed++;
      } else if (seat.startsWith('G-ROT') || seat.startsWith('GROT')) {
        zoneCounts.girlsRot++;
      } else if (seat.startsWith('B-A') || seat.startsWith('B-B') || seat.startsWith('A') || seat.startsWith('B')) {
        zoneCounts.boysAB++;
      } else if (seat.startsWith('B-C') || seat.startsWith('C')) {
        zoneCounts.boysC++;
      } else if (seat.startsWith('B-D') || seat.startsWith('D')) {
        zoneCounts.boysD++;
      } else {
        zoneCounts.boysRot++;
      }
    });

    zoneChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Girls Fixed (60)', 'Girls Rot (20)', 'Boys A/B (46)', 'Boys C (48)', 'Boys D (30)', 'Boys Rot (60)'],
        datasets: [{
          data: [
            zoneCounts.girlsFixed,
            zoneCounts.girlsRot,
            zoneCounts.boysAB,
            zoneCounts.boysC,
            zoneCounts.boysD,
            zoneCounts.boysRot
          ],
          backgroundColor: [
            '#e83e8c',
            '#fd7e14',
            '#0d6efd',
            '#0dcaf0',
            '#20c997',
            '#6c757d'
          ],
          borderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { font: { size: 11 } }
          }
        }
      }
    });
  }
};
