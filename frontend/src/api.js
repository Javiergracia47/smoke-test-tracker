const API_BASE = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api";



export function getStoredUser() {

const raw = localStorage.getItem("st_user");

return raw ? JSON.parse(raw) : null;

}



export function clearSession() {

localStorage.removeItem("st_access");

localStorage.removeItem("st_refresh");

localStorage.removeItem("st_user");

}



async function refreshAccessToken() {

const refresh = localStorage.getItem("st_refresh");

if (!refresh) return null;



const res = await fetch(`${API_BASE}/auth/refresh/`, {

method: "POST",

headers: { "Content-Type": "application/json" },

body: JSON.stringify({ refresh }),

});



if (!res.ok) {

clearSession();

return null;

}



const data = await res.json();

localStorage.setItem("st_access", data.access);

return data.access;

}



export async function apiFetch(endpoint, options = {}) {

let token = localStorage.getItem("st_access");

const isFormData = options.body instanceof FormData;



const buildHeaders = (t) => ({

...(isFormData ? {} : { "Content-Type": "application/json" }),

...(t ? { Authorization: `Bearer ${t}` } : {}),

...(options.headers || {}),

});



let res = await fetch(`${API_BASE}${endpoint}`, {

...options,

headers: buildHeaders(token),

});



if (res.status === 401 && localStorage.getItem("st_refresh")) {

token = await refreshAccessToken();

if (token) {

res = await fetch(`${API_BASE}${endpoint}`, {

...options,

headers: buildHeaders(token),

});

}

}



if (!res.ok) {

const errorData = await res.json().catch(() => ({}));

const message =

errorData.detail ||

Object.values(errorData).flat().join(" ") ||

`Error HTTP ${res.status}`;

throw new Error(message);

}



if (res.status === 204) return null;

return res.json();

}



export const api = {

// Autenticación

async login(email, password) {

const res = await fetch(`${API_BASE}/auth/login/`, {

method: "POST",

headers: { "Content-Type": "application/json" },

body: JSON.stringify({ email, password }),

});

if (!res.ok) {

throw new Error("Credenciales inválidas. Verifica tu correo y contraseña.");

}

const data = await res.json();

localStorage.setItem("st_access", data.access);

localStorage.setItem("st_refresh", data.refresh);

localStorage.setItem("st_user", JSON.stringify(data.user));

return data.user;

},



// Usuarios y catálogos

getUsuarios: () => apiFetch("/usuarios/"),

crearUsuario: (payload) =>

apiFetch("/usuarios/", { method: "POST", body: JSON.stringify(payload) }),

eliminarUsuario: (id) =>

apiFetch(`/usuarios/${id}/`, { method: "DELETE" }),



getAmbientes: () => apiFetch("/ambientes/"),

crearAmbiente: (payload) => {

const body = typeof payload === "string" ? { nombre: payload } : payload;

return apiFetch("/ambientes/", { method: "POST", body: JSON.stringify(body) });

},



// Escenarios maestros

getEscenarios: () => apiFetch("/escenarios/"),

crearEscenario: (payload) =>

apiFetch("/escenarios/", { method: "POST", body: JSON.stringify(payload) }),



// Ejecuciones

getEjecuciones: (ambienteId) =>

apiFetch(ambienteId ? `/ejecuciones/?ambiente=${ambienteId}` : "/ejecuciones/"),

crearEjecucion: (payload) => {

const body = typeof payload === "object" ? payload : { ambiente: payload };

return apiFetch("/ejecuciones/", { method: "POST", body: JSON.stringify(body) });

},

finalizarEjecucion: (ejecucionId) =>

apiFetch(`/ejecuciones/${ejecucionId}/finalizar/`, { method: "POST" }),



// Resultados de pruebas

getResultados: (ejecucionId) =>

apiFetch(ejecucionId ? `/resultados/?ejecucion=${ejecucionId}` : "/resultados/"),

crearResultado: (payload) =>

apiFetch("/resultados/", { method: "POST", body: JSON.stringify(payload) }),

actualizarResultado: (id, payload) =>

apiFetch(`/resultados/${id}/`, {

method: "PATCH",

body: JSON.stringify(payload),

}),

eliminarResultado: (id) =>

apiFetch(`/resultados/${id}/`, { method: "DELETE" }),



// Evidencias (multipart/form-data)

subirEvidencia: (resultadoId, file) => {

const formData = new FormData();

formData.append("resultado", resultadoId);

formData.append("archivo", file);

return apiFetch("/evidencias/", { method: "POST", body: formData });

},



// Auditoría y notificaciones

getAuditoria: (ejecucionId) =>

apiFetch(ejecucionId ? `/auditoria/?ejecucion=${ejecucionId}` : "/auditoria/"),

getNotificaciones: () => apiFetch("/notificaciones/"),

marcarNotificacionLeida: (id) =>

apiFetch(`/notificaciones/${id}/marcar_leida/`, { method: "POST" }),

marcarTodasLeidas: () =>

apiFetch("/notificaciones/marcar_todas_leidas/", { method: "POST" }),

}; 