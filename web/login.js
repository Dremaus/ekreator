// Logowanie PIN. Bez inline handlerów; błędy przez role="alert".

const form = document.querySelector('#login-form');
const pin = document.querySelector('#pin');
const submit = document.querySelector('#login-submit');
const errorBox = document.querySelector('#login-error');

function nextUrl() {
  const next = new URLSearchParams(window.location.search).get('next');
  if (next && next.startsWith('/')) return next;
  if (window.location.hash) return `/admin${window.location.hash}`;
  return '/admin';
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  pin.setAttribute('aria-invalid', 'true');
  pin.focus();
  pin.select();
}

function clearError() {
  errorBox.hidden = true;
  errorBox.textContent = '';
  pin.removeAttribute('aria-invalid');
}

async function checkSession() {
  try {
    const response = await fetch('/api/session', { headers: { accept: 'application/json' } });
    if (!response.ok) return;
    const session = await response.json();
    if (session.authenticated) window.location.replace(nextUrl());
  } catch {
    // brak sieci lokalnego serwera — formularz pokaże błąd przy próbie logowania
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearError();
  const value = pin.value.trim();
  if (!/^\d{6,12}$/.test(value)) {
    showError('PIN musi mieć 6–12 cyfr.');
    return;
  }
  submit.disabled = true;
  submit.textContent = 'Sprawdzam…';
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pin: value }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) {
      window.location.replace(nextUrl());
      return;
    }
    if (response.status === 429) {
      showError(data?.error?.message ?? 'Za dużo prób. Odczekaj kilka minut.');
      return;
    }
    if (response.status === 403) {
      showError('Serwer odrzucił żądanie z tego adresu.');
      return;
    }
    const remaining = Number.isInteger(data.remaining) ? ` Pozostało prób: ${data.remaining}.` : '';
    showError(`Niepoprawny PIN.${remaining}`);
  } catch {
    showError('Brak połączenia z lokalnym serwerem eKreatora.');
  } finally {
    submit.disabled = false;
    submit.textContent = 'Wejdź do panelu';
  }
});

pin.addEventListener('input', clearError);
checkSession();
