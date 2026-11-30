/**
 * Authentication Module for Prime Reading Library POS
 * Handles authenticated API sign-in for the POS.
 */

const AuthModule = {
  init() {
    this.setupEventListeners();
    this.checkAuthState();
  },

  isLoggedIn() {
    return LibraryApi.isAuthenticated();
  },

  checkAuthState() {
    const loginOverlay = document.getElementById('login-screen-overlay');
    const appWrapper = document.getElementById('app-wrapper');

    if (this.isLoggedIn()) {
      if (loginOverlay) loginOverlay.classList.add('d-none');
      if (appWrapper) appWrapper.classList.remove('d-none');
    } else {
      if (loginOverlay) loginOverlay.classList.remove('d-none');
      if (appWrapper) appWrapper.classList.add('d-none');
    }
  },

  setupEventListeners() {
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleLogin();
      });
    }

    // Toggle password visibility
    const togglePassBtn = document.getElementById('btn-toggle-password');
    const passInput = document.getElementById('login-password-input');
    if (togglePassBtn && passInput) {
      togglePassBtn.addEventListener('click', () => {
        const isPass = passInput.type === 'password';
        passInput.type = isPass ? 'text' : 'password';
        togglePassBtn.innerHTML = isPass ? '<i class="bi bi-eye-slash-fill"></i>' : '<i class="bi bi-eye-fill"></i>';
      });
    }

    // Logout buttons (desktop & mobile)
    const logoutDesktop = document.getElementById('btn-app-logout');
    if (logoutDesktop) {
      logoutDesktop.addEventListener('click', () => this.handleLogout());
    }

    const logoutMobile = document.getElementById('btn-mobile-logout');
    if (logoutMobile) {
      logoutMobile.addEventListener('click', () => this.handleLogout());
    }
  },

  async handleLogin() {
    const emailInput = document.getElementById('login-email-input');
    const passInput = document.getElementById('login-password-input');
    const alertBox = document.getElementById('login-alert-box');

    const email = (emailInput.value || '').trim();
    const pass = passInput.value || '';

    try {
      await LibraryApi.login(email, pass, document.getElementById('login-remember-check')?.checked);
      if (alertBox) alertBox.classList.add('d-none');

      const loginOverlay = document.getElementById('login-screen-overlay');
      const appWrapper = document.getElementById('app-wrapper');

      if (loginOverlay) loginOverlay.classList.add('d-none');
      if (appWrapper) appWrapper.classList.remove('d-none');

      showToast('Signed in successfully.', 'success');

      // Refresh Dashboard and other views
      if (window.DashboardModule) DashboardModule.init();
      if (window.SeatsModule) SeatsModule.init();
    } catch (error) {
      if (alertBox) {
        alertBox.textContent = error.message || 'Unable to sign in. Please check your credentials.';
        alertBox.classList.remove('d-none');
      }
      showToast('Sign-in failed.', 'danger');
    }
  },

  handleLogout() {
    showConfirmModal(
      'Logout from Library POS?',
      'Are you sure you want to log out of Prime Reading Library admin session?',
      'Logout',
      async () => {
        await LibraryApi.logout();
        const loginOverlay = document.getElementById('login-screen-overlay');
        const appWrapper = document.getElementById('app-wrapper');

        if (loginOverlay) {
          loginOverlay.classList.remove('d-none');
          const passInput = document.getElementById('login-password-input');
          if (passInput) passInput.value = '';
          const alertBox = document.getElementById('login-alert-box');
          if (alertBox) alertBox.classList.add('d-none');
        }
        if (appWrapper) appWrapper.classList.add('d-none');

        showToast('Logged out successfully.', 'info');
      }
    );
  }
};
