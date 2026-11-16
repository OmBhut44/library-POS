/**
 * Settings & Backup Module for Pixeline Library POS
 * Manages Business profile details, Base64 logo upload, JSON full backup & restore, and demo data reset.
 */

const SettingsModule = {

  init() {
    this.loadFormValues();
    this.setupEventListeners();
  },

  setupEventListeners() {
    // Form Submit
    const form = document.getElementById('settings-profile-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveProfileSettings();
      });
    }

    // Logo Upload
    const logoInput = document.getElementById('logo-upload-input');
    if (logoInput) {
      logoInput.addEventListener('change', (e) => this.handleLogoUpload(e));
    }

    const removeLogoBtn = document.getElementById('btn-remove-logo');
    if (removeLogoBtn) {
      removeLogoBtn.addEventListener('click', () => this.removeLogo());
    }

    // Export Backup JSON
    const exportJsonBtn = document.getElementById('btn-export-json-backup');
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener('click', () => this.exportJSONBackup());
    }

    // Restore Backup JSON
    const restoreInput = document.getElementById('restore-json-input');
    if (restoreInput) {
      restoreInput.addEventListener('change', (e) => this.restoreJSONBackup(e));
    }

    // Remove & Add Default Data
    const removeDataBtn = document.getElementById('btn-remove-demo-data');
    if (removeDataBtn) {
      removeDataBtn.addEventListener('click', () => this.confirmRemoveDefaultData());
    }

    const addDataBtn = document.getElementById('btn-add-demo-data');
    if (addDataBtn) {
      addDataBtn.addEventListener('click', () => this.confirmAddDefaultData());
    }

    const resetBtn = document.getElementById('btn-reset-demo-data');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => this.confirmAddDefaultData());
    }
  },

  loadFormValues() {
    const settings = DataManager.getSettings();

    document.getElementById('set-lib-name').value = settings.libraryName || 'ULTIMATE SOLUTIONS';
    const sloganInput = document.getElementById('set-lib-slogan');
    if (sloganInput) sloganInput.value = settings.slogan || 'BUILD • TRANSFORM • GROW';

    document.getElementById('set-lib-phone').value = settings.phone || '';
    document.getElementById('set-lib-address').value = settings.address || '';
    document.getElementById('set-lib-email').value = settings.email || '';
    document.getElementById('set-lib-upi').value = settings.upiId || '';
    document.getElementById('set-inv-prefix').value = settings.invoicePrefix || 'US-INV-';
    document.getElementById('set-inv-seq').value = settings.nextInvoiceSeq || 1001;

    // Sidebar & Branding title updates
    const sidebarName = document.getElementById('sidebar-lib-name');
    if (sidebarName) sidebarName.textContent = settings.libraryName || 'Ultimate Solutions';
    const sidebarSlogan = document.getElementById('sidebar-lib-slogan');
    if (sidebarSlogan) sidebarSlogan.textContent = settings.slogan || 'BUILD • TRANSFORM • GROW';

    const mobileName = document.getElementById('mobile-brand-name');
    if (mobileName) mobileName.textContent = settings.libraryName || 'Ultimate Solutions';
    const mobileLabel = document.getElementById('mobileSidebarLabel');
    if (mobileLabel) mobileLabel.textContent = settings.libraryName || 'Ultimate Solutions';

    // Logo preview update
    this.updateLogoDisplay(settings.logoBase64);
  },

  saveProfileSettings() {
    const settings = DataManager.getSettings();

    settings.libraryName = document.getElementById('set-lib-name').value.trim() || 'ULTIMATE SOLUTIONS';
    const sloganInput = document.getElementById('set-lib-slogan');
    if (sloganInput) settings.slogan = sloganInput.value.trim() || 'BUILD • TRANSFORM • GROW';

    settings.phone = document.getElementById('set-lib-phone').value.trim();
    settings.address = document.getElementById('set-lib-address').value.trim();
    settings.email = document.getElementById('set-lib-email').value.trim();
    settings.upiId = document.getElementById('set-lib-upi').value.trim();
    settings.invoicePrefix = document.getElementById('set-inv-prefix').value.trim();
    settings.nextInvoiceSeq = parseInt(document.getElementById('set-inv-seq').value, 10) || 1001;

    DataManager.saveSettings(settings);
    showToast('Business profile & slogan saved successfully!', 'success');

    this.loadFormValues();
    BillingModule.resetPOSForm();
  },

  handleLogoUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 1024 * 1024) { // 1MB limit
      showToast('Image size should be less than 1MB!', 'warning');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target.result;
      const settings = DataManager.getSettings();
      settings.logoBase64 = base64;
      DataManager.saveSettings(settings);

      this.updateLogoDisplay(base64);
      showToast('Logo uploaded successfully!', 'success');
    };

    reader.readAsDataURL(file);
  },

  removeLogo() {
    const settings = DataManager.getSettings();
    settings.logoBase64 = 'assets/img/ultimate-solutions-logo.png';
    DataManager.saveSettings(settings);
    this.updateLogoDisplay('assets/img/ultimate-solutions-logo.png');
    showToast('Reset to default Ultimate Solutions logo.', 'info');
  },

  updateLogoDisplay(base64) {
    const logoSrc = base64 || 'assets/img/ultimate-solutions-logo.png';
    const isCustomUpload = base64 && base64.startsWith('data:');
    const settingsPreview = document.getElementById('settings-logo-img-preview');
    const settingsPlaceholder = document.getElementById('settings-logo-placeholder');
    const removeBtn = document.getElementById('btn-remove-logo');

    const sidebarImg = document.getElementById('sidebar-logo-img');
    const sidebarIcon = document.getElementById('sidebar-logo-icon');

    if (settingsPreview) {
      settingsPreview.src = logoSrc;
      settingsPreview.classList.remove('d-none');
    }
    if (settingsPlaceholder) settingsPlaceholder.classList.add('d-none');
    if (removeBtn) {
      if (isCustomUpload) {
        removeBtn.classList.remove('d-none');
      } else {
        removeBtn.classList.add('d-none');
      }
    }

    if (sidebarImg) {
      sidebarImg.src = 'assets/img/prime-library-icon.png';
      sidebarImg.classList.remove('d-none');
    }
    if (sidebarIcon) sidebarIcon.classList.add('d-none');
  },

  exportJSONBackup() {
    const jsonStr = DataManager.exportFullBackupJSON();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Pixeline_Full_Backup_${formatDateISO(new Date())}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Full JSON Backup downloaded successfully!', 'success');
  },

  restoreJSONBackup(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        DataManager.restoreFullBackupJSON(event.target.result);
        showToast('Backup restored successfully!', 'success');

        // Reload page to re-initialize state
        setTimeout(() => location.reload(), 1000);
      } catch (err) {
        console.error(err);
        showToast('Invalid backup JSON file!', 'danger');
      }
    };
    reader.readAsText(file);
  },

  confirmRemoveDefaultData() {
    showConfirmModal(
      'Remove All Default Data?',
      'This will remove all current members, invoices, and waiting list records, leaving your library system completely empty and clean. Continue?',
      'Remove Data',
      () => {
        DataManager.clearAllData();
        showToast('All default data removed successfully.', 'info');
        setTimeout(() => location.reload(), 600);
      }
    );
  },

  confirmAddDefaultData() {
    showConfirmModal(
      'Add Default Sample Data?',
      'This will populate your library with default sample members across Girls and Boys sections, realistic invoices, and waiting list records. Continue?',
      'Add Default Data',
      () => {
        DataManager.seedSampleData(true);
        showToast('Default sample data loaded successfully!', 'success');
        setTimeout(() => location.reload(), 600);
      }
    );
  },

  confirmResetDemo() {
    this.confirmAddDefaultData();
  }
};
