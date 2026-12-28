'use client';

export function AccountControl() {
  async function logout() {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: '{}'
    });
    window.location.assign('/sign-in');
  }
  return <button className="cloud-account-logout" type="button" onClick={() => void logout()}>Выйти</button>;
}
