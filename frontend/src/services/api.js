const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

async function request(path, options = {}) {
  const token = localStorage.getItem("raksha_token");
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error("Unable to reach RAKSHA AI backend. Ensure the FastAPI server is running.");
  }

  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      (typeof data === "object" && data?.detail && (Array.isArray(data.detail) ? data.detail[0]?.msg : data.detail)) ||
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return data;
}

export const api = {
  getHealth: () => request("/api/health"),
  demoLogin: (payload) =>
    request("/api/auth/demo-login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMe: () => request("/api/auth/me"),

  // Incidents & AI
  classifyPreview: (description) =>
    request("/api/incidents/classify-preview", {
      method: "POST",
      body: JSON.stringify({ description }),
    }),
  analyzeImage: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return request("/api/image-analysis/analyze", {
      method: "POST",
      body: formData,
    });
  },
  createIncident: (payload) =>
    request("/api/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listIncidents: ({ status = "", category = "", priority = "" } = {}) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (category) params.set("category", category);
    if (priority) params.set("priority", priority);
    const qs = params.toString();
    return request(`/api/incidents${qs ? `?${qs}` : ""}`);
  },
  acceptIncident: (id) =>
    request(`/api/incidents/${id}/accept`, {
      method: "POST",
    }),
  updateIncidentStatus: (id, payload) =>
    request(`/api/incidents/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Resources
  listResources: () => request("/api/resources"),
  createResource: (payload) =>
    request("/api/resources", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateResource: (id, payload) =>
    request(`/api/resources/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  // Optimization
  runOptimization: (triggerReason = "Manual command-centre run") =>
    request(`/api/optimization/run?trigger_reason=${encodeURIComponent(triggerReason)}`, {
      method: "POST",
    }),
  getOptimizationResults: () => request("/api/optimization/results"),
  approveAssignment: (assignmentId) =>
    request(`/api/optimization/approve/${assignmentId}`, {
      method: "POST",
    }),

  // Analytics & Notifications
  getAnalytics: () => request("/api/analytics"),
  listNotifications: () => request("/api/notifications"),

  // Simulation Mode
  simulateScenario: (scenario) =>
    request(`/api/simulation/generate/${scenario}`, {
      method: "POST",
    }),
  simulateResourceFailure: () =>
    request("/api/simulation/resource-failure", {
      method: "POST",
    }),
  resetSimulation: () =>
    request("/api/simulation/reset", {
      method: "POST",
    }),

  // Feature 1: Multilingual Voice Reporting
  interpretVoice: (transcript, language) =>
    request("/api/voice/interpret", {
      method: "POST",
      body: JSON.stringify({ transcript, language }),
    }),

  // Feature 2: Duplicate Detection
  listDuplicates: () => request("/api/incidents/duplicates"),
  resolveDuplicate: (incidentId, action, notes = "") =>
    request(`/api/incidents/${incidentId}/duplicate-action`, {
      method: "POST",
      body: JSON.stringify({ action, notes }),
    }),

  // Feature 3: Community Responder Network
  listVolunteers: () => request("/api/volunteers"),
  registerVolunteer: (payload) =>
    request("/api/volunteers/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyVolunteer: (volunteerId) =>
    request(`/api/volunteers/${volunteerId}/verify`, {
      method: "POST",
    }),
  updateVolunteer: (volunteerId, payload) =>
    request(`/api/volunteers/${volunteerId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getVolunteerRequests: (volunteerId) =>
    request(`/api/volunteers/${volunteerId}/requests`),
  respondVolunteerTask: (volunteerId, incident_id, action) =>
    request(`/api/volunteers/${volunteerId}/respond`, {
      method: "POST",
      body: JSON.stringify({ incident_id, action }),
    }),

  // Feature 5: Performance Intelligence
  getPerformanceAnalytics: (range = "30d", startDate = "", endDate = "") => {
    const params = new URLSearchParams({ range });
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    return request(`/api/analytics/performance?${params.toString()}`);
  },
};
