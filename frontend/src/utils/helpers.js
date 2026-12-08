export const ESTADOS = ["OK", "Fallido", "Bloqueado", "Pendiente"];
export const SEVS = ["BLOCKER", "CRITICAL", "MAJOR", "MINOR"];
export const COL = {
  OK: "#16A06B",
  Fallido: "#D6403F",
  Bloqueado: "#E5A00D",
  Pendiente: "#A3AFBC",
};
export const MES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export const ahora = () => new Date().toISOString().slice(0, 16).replace("T", " ");
export const hoy = () => new Date().toISOString().slice(0, 10);
export const fmtFecha = (d) => (d ? `${d.slice(8, 10)}-${MES[+d.slice(5, 7) - 1]}` : "");
export const uid = () => Math.random().toString(36).slice(2, 9);

export async function sha256(texto) {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
    return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch {
    return "p:" + btoa(unescape(encodeURIComponent(texto)));
  }
}

export function badgeEstado(estado) {
  const mapa = {
    OK: "text-bg-success",
    Fallido: "text-bg-danger",
    Bloqueado: "text-bg-warning",
    Pendiente: "text-bg-secondary",
    Eliminado: "text-bg-dark",
  };
  return mapa[estado] || "text-bg-secondary";
}