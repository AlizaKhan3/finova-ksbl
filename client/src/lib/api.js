const BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:4318';

export async function api(path, { method = 'GET', body } = {}) {
  const token = localStorage.getItem('finova_token');
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the FINOVA API. Start the server on port 4318.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed');
    error.status = response.status;
    throw error;
  }
  return data;
}
