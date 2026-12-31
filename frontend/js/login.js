(function () {
  document.getElementById('year').textContent = new Date().getFullYear();

  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const errorBox = document.getElementById('login-error');
  const submitBtn = document.getElementById('login-btn');
  const togglePwdBtn = document.getElementById('toggle-pwd');

  // Redirect if already signed in
  fetch('/api/auth/me', { credentials: 'include' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && data.success && data.user) {
        window.location.replace('/');
      }
    })
    .catch(() => {});

  togglePwdBtn.addEventListener('click', () => {
    const isPwd = passwordInput.type === 'password';
    passwordInput.type = isPwd ? 'text' : 'password';
    togglePwdBtn.textContent = isPwd ? 'Hide' : 'Show';
  });

  document.querySelectorAll('[data-demo-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      emailInput.value = btn.getAttribute('data-demo-email');
      passwordInput.value = btn.getAttribute('data-demo-pwd');
      errorBox.classList.add('hidden');
    });
  });

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.classList.add('hidden');

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showError('Please enter both email and password.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing in...';

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showError(data.message || 'Login failed. Please check your credentials.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Sign In to CorpFlow';
        return;
      }

      window.location.replace('/');
    } catch (_err) {
      showError('Unable to reach the server. Please verify the backend is running.');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In to CorpFlow';
    }
  });
})();
