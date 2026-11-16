/**
 * Visual Seat Matrix Module for Prime Reading Library POS
 * Renders interactive grid of library seats categorized as per Gujarati handwritten layout:
 * - GIRL SECTION (80 Seats): Zone A (1-28), Zone B (1-32), Rotation (20 Seats)
 * - BOYS SECTION (184 Seats): Zone A (1-23), Zone B (1-23), Zone C (1-48), Zone D (1-30), Rotation (60 Seats)
 * Total Capacity: 264 Seats
 * Supports Multi-Shift Seat Sharing (Morning, Evening, Night, Full Day)
 */

const ZONE_CONFIG = [
  // 👧 GIRLS SECTION (Total: 80 Seats)
  {
    section: 'GIRL',
    zone: 'GIRL-A',
    title: '👧 Girls - Zone A (Fixed Seats 1 to 28)',
    shortTitle: 'Girls A',
    prefix: 'G-A',
    count: 28,
    sectionTitle: '👧 Girls Section (80 Seats)'
  },
  {
    section: 'GIRL',
    zone: 'GIRL-B',
    title: '👧 Girls - Zone B (Fixed Seats 1 to 32)',
    shortTitle: 'Girls B',
    prefix: 'G-B',
    count: 32,
    sectionTitle: '👧 Girls Section (80 Seats)'
  },
  {
    section: 'GIRL',
    zone: 'GIRL-ROT',
    title: '👧 Girls - Rotation / Floating (20 Seats)',
    shortTitle: 'Girls Rot',
    prefix: 'G-Rot-',
    count: 20,
    sectionTitle: '👧 Girls Section (80 Seats)'
  },

  // 👦 BOYS SECTION (Total: 184 Seats)
  {
    section: 'BOYS',
    zone: 'BOYS-A',
    title: '👦 Boys - Zone A (Fixed Seats 1 to 23)',
    shortTitle: 'Boys A',
    prefix: 'B-A',
    count: 23,
    sectionTitle: '👦 Boys Section (184 Seats)'
  },
  {
    section: 'BOYS',
    zone: 'BOYS-B',
    title: '👦 Boys - Zone B (Fixed Seats 1 to 23)',
    shortTitle: 'Boys B',
    prefix: 'B-B',
    count: 23,
    sectionTitle: '👦 Boys Section (184 Seats)'
  },
  {
    section: 'BOYS',
    zone: 'BOYS-C',
    title: '👦 Boys - Zone C (Fixed Seats 1 to 48)',
    shortTitle: 'Boys C',
    prefix: 'B-C',
    count: 48,
    sectionTitle: '👦 Boys Section (184 Seats)'
  },
  {
    section: 'BOYS',
    zone: 'BOYS-D',
    title: '👦 Boys - Zone D (Fixed Seats 1 to 30)',
    shortTitle: 'Boys D',
    prefix: 'B-D',
    count: 30,
    sectionTitle: '👦 Boys Section (184 Seats)'
  },
  {
    section: 'BOYS',
    zone: 'BOYS-ROT',
    title: '👦 Boys - Rotation / Floating (60 Seats)',
    shortTitle: 'Boys Rot',
    prefix: 'B-Rot-',
    count: 60,
    sectionTitle: '👦 Boys Section (184 Seats)'
  }
];

let selectedSeatZoneFilter = 'ALL';
let selectedSeatShiftFilter = 'ALL';

const SeatsModule = {

  init() {
    this.renderGrid();
    this.setupEventListeners();
  },

  setupEventListeners() {
    // Zone buttons
    document.querySelectorAll('.seat-zone-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.seat-zone-btn').forEach(b => {
          b.classList.remove('active', 'btn-primary');
          b.classList.add('btn-outline-secondary');
        });

        btn.classList.remove('btn-outline-secondary');
        btn.classList.add('active', 'btn-primary');

        selectedSeatZoneFilter = btn.getAttribute('data-zone');
        this.renderGrid();
      });
    });

    // Shift filter
    const shiftFilter = document.getElementById('seat-filter-shift');
    if (shiftFilter) {
      shiftFilter.addEventListener('change', (e) => {
        selectedSeatShiftFilter = e.target.value;
        this.renderGrid();
      });
    }
  },

  renderGrid() {
    const container = document.getElementById('seat-grid-container');
    if (!container) return;

    container.innerHTML = '';
    const members = DataManager.getMembers().filter(m => m.status !== 'vacated');

    // Filter zones to show
    let zonesToDisplay = ZONE_CONFIG;
    if (selectedSeatZoneFilter === 'GIRL') {
      zonesToDisplay = ZONE_CONFIG.filter(z => z.section === 'GIRL');
    } else if (selectedSeatZoneFilter === 'BOYS') {
      zonesToDisplay = ZONE_CONFIG.filter(z => z.section === 'BOYS');
    } else if (selectedSeatZoneFilter !== 'ALL') {
      zonesToDisplay = ZONE_CONFIG.filter(z => z.zone === selectedSeatZoneFilter || z.prefix === selectedSeatZoneFilter);
    }

    // Helper for matching all active occupants on a seat
    const getOccupantsForSeat = (prefix, i) => {
      const standardSeatNo = prefix + i;
      const standardUpper = standardSeatNo.toUpperCase();

      return members.filter(m => {
        const mSeat = (m.seatNo || '').trim().toUpperCase();
        if (mSeat === standardUpper) return true;

        // Backward compatibility for legacy sample seats
        if (prefix === 'B-A' && mSeat === ('A' + i)) return true;
        if (prefix === 'B-B' && mSeat === ('B' + i)) return true;
        if (prefix === 'B-C' && mSeat === ('C' + i)) return true;
        if (prefix === 'B-D' && mSeat === ('D' + i)) return true;
        if (prefix === 'B-Rot-' && (mSeat === ('ROTATION-' + i) || mSeat === ('ROT-' + i))) return true;

        return false;
      });
    };

    zonesToDisplay.forEach(config => {
      const zoneCard = document.createElement('div');
      zoneCard.className = 'card border-0 shadow-sm rounded-4 mb-4 zone-card';

      // Count occupied seats in zone
      let occupiedInZone = 0;
      for (let i = 1; i <= config.count; i++) {
        const occ = getOccupantsForSeat(config.prefix, i);
        if (occ.length > 0) occupiedInZone++;
      }

      const isGirl = config.section === 'GIRL';
      const badgeColor = isGirl ? 'bg-danger-subtle text-danger border-danger-subtle' : 'bg-primary-subtle text-primary border-primary-subtle';

      // Header
      const header = document.createElement('div');
      header.className = 'card-header bg-transparent border-0 p-3 pb-0 d-flex justify-content-between align-items-center';
      header.innerHTML = `
        <h6 class="fw-bold mb-0 ${isGirl ? 'text-danger' : 'text-primary'}">
          <i class="bi ${isGirl ? 'bi-gender-female' : 'bi-gender-male'} me-2"></i>${config.title}
        </h6>
        <span class="badge ${badgeColor} border">${occupiedInZone} / ${config.count} Occupied (${Math.round((occupiedInZone / config.count) * 100)}%)</span>
      `;
      zoneCard.appendChild(header);

      // Body / Grid
      const body = document.createElement('div');
      body.className = 'card-body p-3';

      const grid = document.createElement('div');
      grid.className = 'seat-grid';

      for (let i = 1; i <= config.count; i++) {
        const seatNo = config.prefix + i;
        const occupants = getOccupantsForSeat(config.prefix, i);

        // Friendly short label (e.g. A1, B12, R5)
        const shortNum = config.prefix.includes('Rot') ? `R${i}` : (config.prefix.replace(/^[GB]-/, '') + i);

        // Check slot usage
        let hasFullDay = false;
        let hasMorning = false;
        let hasEvening = false;
        let hasNight = false;

        occupants.forEach(m => {
          const s = (m.shift || 'Full Day').toLowerCase();
          if (s.includes('full') || s.includes('24')) hasFullDay = true;
          if (s.includes('morn')) hasMorning = true;
          if (s.includes('even')) hasEvening = true;
          if (s.includes('night')) hasNight = true;
        });

        // Filter by Shift if selected
        if (selectedSeatShiftFilter !== 'ALL') {
          const filterLower = selectedSeatShiftFilter.toLowerCase();
          if (filterLower.includes('full') && !hasFullDay && occupants.length > 0) {
            // Not a full day seat
          }
        }

        const seatBox = document.createElement('div');
        seatBox.className = 'seat-box';

        if (occupants.length === 0) {
          // VACANT SEAT
          seatBox.classList.add('seat-vacant');
          seatBox.innerHTML = `
            <span class="seat-number">${shortNum}</span>
            <span class="seat-subtext text-muted">Vacant</span>
          `;
          seatBox.setAttribute('title', `Seat ${seatNo} is Vacant. Click to assign.`);
          seatBox.addEventListener('click', () => {
            MembersModule.openAddModal(seatNo);
          });

        } else if (hasFullDay || (hasMorning && hasEvening && hasNight)) {
          // FULLY OCCUPIED SEAT
          const primaryMem = occupants[0];
          const info = getMemberStatusInfo(primaryMem.endingDate);

          if (info.status === 'active') {
            seatBox.classList.add('seat-active');
          } else if (info.status === 'expiring') {
            seatBox.classList.add('seat-expiring');
          } else {
            seatBox.classList.add('seat-expired');
          }

          const label = occupants.length === 1 ? primaryMem.name.split(' ')[0] : `${occupants.length} Users`;
          seatBox.innerHTML = `
            <span class="seat-number">${shortNum}</span>
            <span class="seat-subtext fw-semibold">${label}</span>
            <span class="fs-8 opacity-75">${info.daysLeft < 0 ? 'Exp' : info.daysLeft + 'd'}</span>
          `;

          const occupantNames = occupants.map(o => `${o.name} (${o.shift || 'Full Day'})`).join('\n');
          seatBox.setAttribute('title', `Seat ${seatNo} [Fully Occupied]\n${occupantNames}`);

          seatBox.addEventListener('click', () => {
            this.handleOccupiedSeatClick(seatNo, occupants);
          });

        } else {
          // PARTIALLY OCCUPIED SEAT (Multi-Shift Seat Sharing)
          seatBox.classList.add('seat-partial');

          const slotBadges = `
            <div class="seat-slots-row">
              <span class="slot-pill ${hasMorning ? 'taken' : 'free'}" title="Morning 7AM-1PM: ${hasMorning ? 'Taken' : 'Available'}">M</span>
              <span class="slot-pill ${hasEvening ? 'taken' : 'free'}" title="Evening 1PM-7PM: ${hasEvening ? 'Taken' : 'Available'}">E</span>
              <span class="slot-pill ${hasNight ? 'taken' : 'free'}" title="Night 7PM-12AM: ${hasNight ? 'Taken' : 'Available'}">N</span>
            </div>
          `;

          const firstOcc = occupants[0];
          seatBox.innerHTML = `
            <span class="seat-number">${shortNum}</span>
            <span class="seat-subtext fw-semibold text-truncate" style="max-width: 52px;">${firstOcc.name.split(' ')[0]}</span>
            ${slotBadges}
          `;

          const freeSlots = [];
          if (!hasMorning) freeSlots.push('Morning');
          if (!hasEvening) freeSlots.push('Evening');
          if (!hasNight) freeSlots.push('Night');

          const occupantList = occupants.map(o => `${o.name} [${o.shift || 'Slot'}]`).join(', ');
          seatBox.setAttribute('title', `Seat ${seatNo} (Partial Slot Sharing)\nOccupied: ${occupantList}\nAvailable Slots: ${freeSlots.join(', ')}`);

          seatBox.addEventListener('click', () => {
            this.handleOccupiedSeatClick(seatNo, occupants, freeSlots);
          });
        }

        grid.appendChild(seatBox);
      }

      body.appendChild(grid);
      zoneCard.appendChild(body);
      container.appendChild(zoneCard);
    });
  },

  handleOccupiedSeatClick(seatNo, occupants, freeSlots = []) {
    let occupantsHTML = '';

    occupants.forEach(member => {
      const info = getMemberStatusInfo(member.endingDate);
      occupantsHTML += `
        <div class="card border rounded-3 mb-3 p-3 shadow-none bg-body">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <div>
              <h6 class="fw-bold mb-0 text-dark">${member.name}</h6>
              <small class="text-muted"><i class="bi bi-telephone me-1"></i>${member.contact}</small>
            </div>
            <span class="badge bg-primary fs-7 px-2.5 py-1.5">${member.shift || 'Full Day'}</span>
          </div>

          <div class="fs-8 text-muted mb-2">
            <div><strong>Period:</strong> ${member.joiningDate} to ${member.endingDate}</div>
            <div><strong>Status:</strong> <span class="fw-bold ${info.status === 'expired' ? 'text-danger' : info.status === 'expiring' ? 'text-warning' : 'text-success'}">${info.status.toUpperCase()} (${info.daysLeft} days)</span></div>
            <div><strong>Fees:</strong> Paid ₹${member.feesPaid} | Dues: <strong class="text-danger">₹${member.feesLeft}</strong> | Deposit: <strong class="text-success">₹${member.depositHeld || 0}</strong></div>
          </div>

          <div class="d-flex flex-wrap gap-1 mt-2 pt-2 border-top">
            <button class="btn btn-xs btn-outline-primary" onclick="MembersModule.openIDCardModal('${member.id}')">
              <i class="bi bi-person-vcard me-1"></i>ID Card
            </button>
            <button class="btn btn-xs btn-outline-success" onclick="MembersModule.openRenewModal('${member.id}')">
              <i class="bi bi-arrow-repeat me-1"></i>Renew
            </button>
            <button class="btn btn-xs btn-outline-secondary" onclick="BillingModule.openBillingForMember('${member.id}')">
              <i class="bi bi-receipt me-1"></i>Invoice
            </button>
            <button class="btn btn-xs btn-outline-dark" onclick="MembersModule.openEditModal('${member.id}')">
              <i class="bi bi-pencil me-1"></i>Edit
            </button>
            <button class="btn btn-xs btn-outline-warning text-dark fw-bold" onclick="const m = bootstrap.Modal.getInstance(document.getElementById('customDetailModal')); if (m) m.hide(); if (window.TransferUpgradeModule) TransferUpgradeModule.openModal('${member.id}');">
              <i class="bi bi-arrow-left-right me-1"></i>Transfer / Upgrade
            </button>
            <button class="btn btn-xs btn-danger fw-bold ms-auto" onclick="MembersModule.openVacateModal('${member.id}')">
              <i class="bi bi-box-arrow-left me-1"></i>Vacate & Settle
            </button>
          </div>
        </div>
      `;
    });

    let freeSlotSection = '';
    if (freeSlots && freeSlots.length > 0) {
      freeSlotSection = `
        <div class="alert alert-info py-2 px-3 fs-8 mb-3 d-flex justify-content-between align-items-center">
          <div>
            <strong>Available Slots:</strong> ${freeSlots.join(', ')}
          </div>
          <button class="btn btn-sm btn-primary py-1 px-2 fw-bold" onclick="bootstrap.Modal.getInstance(document.getElementById('customDetailModal')).hide(); MembersModule.openAddModal('${seatNo}')">
            <i class="bi bi-plus-lg me-1"></i>Assign Slot
          </button>
        </div>
      `;
    }

    const content = `
      <div class="text-center mb-3">
        <span class="badge bg-dark fs-6 px-3 py-1 mb-1">Seat: ${seatNo}</span>
        <div class="text-muted fs-8">Multi-Shift Occupancy Details (${occupants.length} Student${occupants.length > 1 ? 's' : ''})</div>
      </div>
      ${freeSlotSection}
      ${occupantsHTML}
    `;

    showCustomDetailModal(`Seat ${seatNo} - Occupants & Shifts`, content);
  }
};
