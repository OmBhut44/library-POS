/**
 * Main Application Orchestrator for Pixeline Library POS
 * Coordinates modular components, tab navigation, global toasts, confirmation modals, theme toggling, and global search.
 */

document.addEventListener('DOMContentLoaded', () => {

  // 1. Seed initial sample data if LocalStorage is empty
  DataManager.seedSampleData(false);

  // 2. Display Today's Date in Sidebar Footer
  const todayDisplay = document.getElementById('today-date-display');
  if (todayDisplay) {
    const now = new Date();
    todayDisplay.textContent = now.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }

  // 3. Initialize all UI Modules
  AuthModule.init();
  DashboardModule.init();
  SeatsModule.init();
  MembersModule.init();
  BillingModule.init();
  PrintCounterModule.init();
  LockersModule.init();
  PassesModule.init();
  ExpensesModule.init();
  WaitingListModule.init();
  ReportsModule.init();
  SettingsModule.init();
  InvoiceStudioModule.init();
  HalfA4PrintModule.init();
  if (window.SmartLedgerModule) SmartLedgerModule.init();
  if (window.TransferUpgradeModule) TransferUpgradeModule.init();
  if (window.ReconciliationModule) ReconciliationModule.init();
  if (window.IntegrationsModule) IntegrationsModule.init();

  // 3b. Sync Brand Title, Slogan and Logo across layout
  const currentSettings = DataManager.getSettings();
  const sidebarTitle = document.getElementById('sidebar-lib-name');
  if (sidebarTitle) sidebarTitle.textContent = currentSettings.libraryName || 'Ultimate Solutions';
  const sidebarSlogan = document.getElementById('sidebar-lib-slogan');
  if (sidebarSlogan) sidebarSlogan.textContent = currentSettings.slogan || 'BUILD • TRANSFORM • GROW';
  const mobileName = document.getElementById('mobile-brand-name');
  if (mobileName) mobileName.textContent = currentSettings.libraryName || 'Ultimate Solutions';
  const mobileLabel = document.getElementById('mobileSidebarLabel');
  if (mobileLabel) mobileLabel.textContent = currentSettings.libraryName || 'Ultimate Solutions';

  // 4. Tab Switch Title Updater & Lazy Renderer
  const tabButtons = document.querySelectorAll('[data-bs-toggle="pill"], [data-bs-toggle="tab"]');
  tabButtons.forEach(btn => {
    btn.addEventListener('shown.bs.tab', (e) => {
      const targetId = e.target.getAttribute('data-bs-target') || e.target.getAttribute('href');

      const titleEl = document.getElementById('current-section-title');
      if (titleEl) {
        if (targetId === '#dashboard-section') titleEl.textContent = 'Dashboard Overview';
        else if (targetId === '#seats-section') titleEl.textContent = 'Visual Seat Matrix';
        else if (targetId === '#lockers-section') titleEl.textContent = 'Dedicated Locker Matrix (50 Units)';
        else if (targetId === '#passes-section') titleEl.textContent = 'Hourly & Daily Walk-In Passes';
        else if (targetId === '#members-section') titleEl.textContent = 'Member Registry';
        else if (targetId === '#billing-section') titleEl.textContent = 'POS Invoicing & Billing History';
        else if (targetId === '#quickpay-section') titleEl.textContent = 'Collect Member Fees (Cashier Desk)';
        else if (targetId === '#ledger-section') titleEl.textContent = 'Student Account Ledger & Financial Dossier';
        else if (targetId === '#duesreconcile-section') titleEl.textContent = 'Dues Recovery & Reconciliation Desk';
        else if (targetId === '#printcounter-section') titleEl.textContent = 'Printing & Xerox Billing Counter';
        else if (targetId === '#invoicestudio-section') titleEl.textContent = 'Invoice Studio & Custom Print Layouts';
        else if (targetId === '#halfa4print-section') titleEl.textContent = 'Half-A4 Invoice Print (2-Time A4 Use)';
        else if (targetId === '#transferupgrade-section') titleEl.textContent = 'Member Seat Transfer & Plan Upgrade Workspace';
        else if (targetId === '#integrations-section') titleEl.textContent = 'Integrations & Messaging Hub';
        else if (targetId === '#expenses-section') titleEl.textContent = 'Expense Tracker & Net P&L';
        else if (targetId === '#waitinglist-section') titleEl.textContent = 'Seat Waiting List';
        else if (targetId === '#reports-section') titleEl.textContent = 'Reports & Data Exchange';
        else if (targetId === '#settings-section') titleEl.textContent = 'System Settings';
      }

      // Re-trigger chart rendering or grid update if switching tabs
      if (targetId === '#dashboard-section') DashboardModule.init();
      else if (targetId === '#seats-section') SeatsModule.renderGrid();
      else if (targetId === '#lockers-section') LockersModule.render();
      else if (targetId === '#passes-section') PassesModule.render();
      else if (targetId === '#members-section') MembersModule.renderTable();
      else if (targetId === '#billing-section') { 
        BillingModule.renderHistory(); 
        PrintCounterModule.render(); 
        if (window.SmartLedgerModule) {
          SmartLedgerModule.updateReconciliationBadge();
          SmartLedgerModule.renderDuesTracker();
        }
        if (window.ReconciliationModule) {
          ReconciliationModule.recalculateCashDrawer();
          ReconciliationModule.renderCashAudits();
        }
      }
      else if (targetId === '#quickpay-section') {
        if (window.SmartLedgerModule) SmartLedgerModule.renderQuickPayPage();
      }
      else if (targetId === '#ledger-section') {
        if (window.SmartLedgerModule) SmartLedgerModule.renderLedgerPage();
      }
      else if (targetId === '#duesreconcile-section' || targetId === '#subtab-duesreconcile') {
        if (window.SmartLedgerModule) {
          SmartLedgerModule.updateReconciliationBadge();
          SmartLedgerModule.renderDuesTracker();
        }
        if (window.ReconciliationModule) {
          ReconciliationModule.recalculateCashDrawer();
          ReconciliationModule.renderCashAudits();
        }
      }
      else if (targetId === '#printcounter-section' || targetId === '#subtab-printcounter') {
        PrintCounterModule.render();
      }
      else if (targetId === '#transferupgrade-section') {
        if (window.TransferUpgradeModule) TransferUpgradeModule.renderPage();
      }
      else if (targetId === '#integrations-section') {
        if (window.IntegrationsModule) IntegrationsModule.render();
      }
      else if (targetId === '#invoicestudio-section') { InvoiceStudioModule.populateInvoiceDropdowns(); InvoiceStudioModule.render(); }
      else if (targetId === '#halfa4print-section') { HalfA4PrintModule.populateInvoiceDropdown(); HalfA4PrintModule.renderPreview(); }
      else if (targetId === '#expenses-section') ExpensesModule.render();
      else if (targetId === '#reports-section') { ReportsModule.renderSummary(); ReportsModule.renderProfitLossReport(); }
    });
  });

  // 5. Global Search Bar Listener & ⌘K / Ctrl+K Shortcut
  const globalSearch = document.getElementById('global-search-input');
  if (globalSearch) {
    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        globalSearch.focus();
        globalSearch.select();
      }
    });

    globalSearch.addEventListener('input', (e) => {
      const val = e.target.value.trim();
      if (!val) return;

      // Switch to Members tab and sync search input
      const memTabBtn = document.getElementById('tab-members-btn');
      if (memTabBtn) memTabBtn.click();

      const memSearch = document.getElementById('member-search-input');
      if (memSearch) {
        memSearch.value = val;
        MembersModule.renderTable();
      }
    });
  }

  // 6. Theme Toggle Handler (Light / Dark)
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const currentTheme = document.documentElement.getAttribute('data-bs-theme');
      const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-bs-theme', newTheme);

      const icon = themeToggleBtn.querySelector('i');
      if (newTheme === 'dark') {
        icon.className = 'bi bi-sun-fill text-warning';
      } else {
        icon.className = 'bi bi-moon-stars-fill text-warning';
      }

      showToast(`Switched to ${newTheme.toUpperCase()} theme`, 'info');
    });
  }

});

/**
 * Toast Notification Utility
 */
function showToast(message, type = 'success') {
  const toastEl = document.getElementById('liveToast');
  const msgBody = document.getElementById('toast-message-body');
  if (!toastEl || !msgBody) return;

  // Set colors and icons
  let iconHtml = '<i class="bi bi-check-circle-fill text-success fs-5"></i>';
  if (type === 'danger' || type === 'error') {
    iconHtml = '<i class="bi bi-x-circle-fill text-danger fs-5"></i>';
  } else if (type === 'warning') {
    iconHtml = '<i class="bi bi-exclamation-triangle-fill text-warning fs-5"></i>';
  } else if (type === 'info') {
    iconHtml = '<i class="bi bi-info-circle-fill text-info fs-5"></i>';
  }

  msgBody.innerHTML = `${iconHtml}<span>${message}</span>`;

  const bsToast = new bootstrap.Toast(toastEl, { delay: 3500 });
  bsToast.show();
}

/**
 * Smooth Rolling Number Counter Animation
 * Animates numbers using an ease-out cubic interpolation
 */
function animateCounter(element, targetValue, duration = 800, prefix = '', suffix = '') {
  if (!element) return;
  const target = parseFloat(targetValue) || 0;
  
  // Check user preference for reduced motion
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    element.textContent = prefix + target.toLocaleString('en-IN') + suffix;
    return;
  }

  const startTime = performance.now();
  const startVal = parseFloat(element.getAttribute('data-raw-val')) || 0;
  element.setAttribute('data-raw-val', target);

  function updateNumber(currentTime) {
    const elapsed = currentTime - startTime;
    const progress = Math.min(elapsed / duration, 1);
    
    // Ease-out cubic curve: 1 - (1 - progress)^3
    const easeOutProgress = 1 - Math.pow(1 - progress, 3);
    const currentVal = Math.round(startVal + (target - startVal) * easeOutProgress);
    
    element.textContent = prefix + currentVal.toLocaleString('en-IN') + suffix;
    
    if (progress < 1) {
      requestAnimationFrame(updateNumber);
    } else {
      element.textContent = prefix + target.toLocaleString('en-IN') + suffix;
    }
  }

  requestAnimationFrame(updateNumber);
}
window.animateCounter = animateCounter;

/**
 * Confirmation Modal Helper
 */
let pendingConfirmAction = null;

function showConfirmModal(title, message, actionBtnText = 'Confirm', onConfirmCallback) {
  document.getElementById('confirmModalTitle').textContent = title;
  document.getElementById('confirmModalMessage').innerHTML = message;

  const actionBtn = document.getElementById('confirmModalActionBtn');
  actionBtn.textContent = actionBtnText;

  pendingConfirmAction = onConfirmCallback;

  const modalEl = document.getElementById('confirmModal');
  const bsModal = bootstrap.Modal.getOrCreateInstance(modalEl);
  bsModal.show();
}

// Bind single confirm action listener
document.addEventListener('DOMContentLoaded', () => {
  const actionBtn = document.getElementById('confirmModalActionBtn');
  if (actionBtn) {
    actionBtn.addEventListener('click', () => {
      const modalEl = document.getElementById('confirmModal');
      const bsModal = bootstrap.Modal.getInstance(modalEl);
      if (bsModal) bsModal.hide();

      if (pendingConfirmAction) {
        pendingConfirmAction();
        pendingConfirmAction = null;
      }
    });
  }
});

/**
 * Custom Detail Modal Helper (For seat popovers / quick view)
 */
function showCustomDetailModal(title, htmlContent) {
  let detailModalEl = document.getElementById('customDetailModal');
  if (!detailModalEl) {
    detailModalEl = document.createElement('div');
    detailModalEl.id = 'customDetailModal';
    detailModalEl.className = 'modal fade';
    detailModalEl.tabIndex = -1;
    detailModalEl.innerHTML = `
      <div class="modal-dialog modal-dialog-centered modal-sm">
        <div class="modal-content border-0 shadow-lg rounded-4">
          <div class="modal-header border-0 pb-0">
            <h6 class="modal-title fw-bold" id="customDetailModalTitle">Detail</h6>
            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
          </div>
          <div class="modal-body p-3" id="customDetailModalBody">
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(detailModalEl);
  }

  document.getElementById('customDetailModalTitle').textContent = title;
  document.getElementById('customDetailModalBody').innerHTML = htmlContent;

  const bsModal = bootstrap.Modal.getOrCreateInstance(detailModalEl);
  bsModal.show();
}

/**
 * Privacy Policy and Terms & Conditions Modal Manager
 */
function openPolicyModal(type = 'privacy') {
  const modalEl = document.getElementById('policyTermsModal');
  if (!modalEl) return;

  const privacyTab = document.getElementById('policy-privacy-tab');
  const termsTab = document.getElementById('policy-terms-tab');

  if (type === 'terms') {
    if (termsTab && typeof bootstrap !== 'undefined') {
      const bsTab = bootstrap.Tab.getOrCreateInstance(termsTab);
      bsTab.show();
    }
  } else {
    if (privacyTab && typeof bootstrap !== 'undefined') {
      const bsTab = bootstrap.Tab.getOrCreateInstance(privacyTab);
      bsTab.show();
    }
  }

  const bsModal = bootstrap.Modal.getOrCreateInstance(modalEl);
  bsModal.show();
}
window.openPolicyModal = openPolicyModal;

/**
 * Printable Library Policy & Terms Documentation Slip
 */
function printPolicyDocument() {
  const activeTab = document.querySelector('#policyPills .nav-link.active');
  const isPrivacy = activeTab && activeTab.id === 'policy-privacy-tab';
  const targetId = isPrivacy ? 'policy-printable-privacy' : 'policy-printable-terms';
  const sourceEl = document.getElementById(targetId);
  if (!sourceEl) return;

  let printSection = document.getElementById('print-section');
  if (!printSection) {
    printSection = document.createElement('div');
    printSection.id = 'print-section';
    document.body.appendChild(printSection);
  }

  printSection.innerHTML = `
    <div style="padding: 24px; font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif; color: #000; background: #fff;">
      <div style="border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 16px; text-align: center;">
        <h3 style="margin: 0; text-transform: uppercase; font-weight: 800; letter-spacing: 1px;">PRIME READING LIBRARY</h3>
        <p style="margin: 4px 0 0 0; font-size: 13px; color: #444;">Study Seat Management & Student Administration Portal</p>
      </div>
      ${sourceEl.innerHTML}
      <div style="margin-top: 30px; padding-top: 10px; border-top: 1px dashed #777; font-size: 11px; text-align: center; color: #555;">
        Prime Reading Library • Official Documentation • Printed on ${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
      </div>
    </div>
  `;

  window.print();
}
window.printPolicyDocument = printPolicyDocument;
