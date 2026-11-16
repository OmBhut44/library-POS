/**
 * Authentication Module for Prime Reading Library POS
 * Handles Admin Login with credentials:
 * Email: admin@gmail.com
 * Password: Admin
 */

const AUTH_STORAGE_KEY = 'prl_admin_logged_in';

const AuthModule = {
  // Hardcoded Admin Credentials
  credentials: {
    email: 'admin@gmail.com',
    password: 'Admin'
  },

  init() {
    this.setupEventListeners();
    this.checkAuthState();
  },

  isLoggedIn() {
    return localStorage.getItem(AUTH_STORAGE_KEY) === 'true';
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

  handleLogin() {
    const emailInput = document.getElementById('login-email-input');
    const passInput = document.getElementById('login-password-input');
    const alertBox = document.getElementById('login-alert-box');

    const email = (emailInput.value || '').trim();
    const pass = passInput.value || '';

    if (email.toLowerCase() === this.credentials.email.toLowerCase() && pass === this.credentials.password) {
      // Valid Credentials
      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
      if (alertBox) alertBox.classList.add('d-none');

      const loginOverlay = document.getElementById('login-screen-overlay');
      const appWrapper = document.getElementById('app-wrapper');

      if (loginOverlay) loginOverlay.classList.add('d-none');
      if (appWrapper) appWrapper.classList.remove('d-none');

      showToast('Welcome back, Admin! Logged in successfully.', 'success');

      // Refresh Dashboard and other views
      if (window.DashboardModule) DashboardModule.init();
      if (window.SeatsModule) SeatsModule.init();
    } else {
      // Invalid Credentials
      if (alertBox) {
        alertBox.textContent = 'Invalid email or password! Please check your credentials.';
        alertBox.classList.remove('d-none');
      }
      showToast('Invalid credentials. Use admin@gmail.com / Admin', 'danger');
    }
  },

  handleLogout() {
    showConfirmModal(
      'Logout from Library POS?',
      'Are you sure you want to log out of Prime Reading Library admin session?',
      'Logout',
      () => {
        localStorage.removeItem(AUTH_STORAGE_KEY);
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
