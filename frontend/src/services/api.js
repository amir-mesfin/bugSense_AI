const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const detail =
      typeof data === 'object' && data !== null && 'detail' in data
        ? Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg).join('; ')
          : String(data.detail)
        : `Request failed with status ${response.status}`;
    throw new Error(detail);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  getDashboardStats: () => request('/api/dashboard/stats'),
  listBugs: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        qs.set(key, String(val));
      }
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/bugs${suffix}`);
  },
  getBug: (id) => request(`/api/bugs/${id}`),
  createBug: (payload) =>
    request('/api/bugs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateBug: (id, payload) =>
    request(`/api/bugs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  predictPriority: (payload) =>
    request('/api/ai/priority', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  searchDuplicates: (payload) =>
    request('/api/ai/duplicates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  reviewDuplicate: (candidateId, payload) =>
    request(`/api/duplicates/${candidateId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
