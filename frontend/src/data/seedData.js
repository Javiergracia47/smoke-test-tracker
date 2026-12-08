import { uid, sha256 } from "../utils/helpers";

export const CATALOGO_INICIAL = [
  ["SMOKE-01-01", "Foundation", "El servicio levanta y responde health-check", "BLOCKER"],
  ["SMOKE-01-02", "Login", "El usuario inicia sesión con credenciales válidas", "BLOCKER"],
  ["SMOKE-01-03", "Login", "El alta de MFA muestra códigos de recuperación una sola vez", "CRITICAL"],
  ["SMOKE-02-01", "Checkout", "El redirect de 3-D Secure entra correctamente", "CRITICAL"],
  ["SMOKE-02-02", "Pagos", "El pago aprobado genera comprobante", "CRITICAL"],
  ["SMOKE-03-01", "Búsqueda", "La búsqueda devuelve resultados relevantes", "MAJOR"],
  ["SMOKE-03-02", "Notificaciones", "Se envía el correo de confirmación", "MINOR"],
].map(([id, modulo, escenario, severidad]) => ({ id, modulo, escenario, severidad }));

export function importarCatalogo(estadoApp, ejId, items) {
  items.forEach((c) => {
    estadoApp.casos.push({
      ejId,
      casoId: c.id,
      modulo: c.modulo,
      escenario: c.escenario,
      severidad: c.severidad,
      tester: "",
      estado: "Pendiente",
      fecha: "",
    });
  });
}

export async function crearDatosIniciales() {
  const testers = ["Mina Farouk", "Leo Marchetti", "Priya Nair", "Aisha Rahman", "Daniel Okafor"];
  const s = {
    testers,
    catalogo: [...CATALOGO_INICIAL],
    ambientes: [],
    ejecuciones: [],
    casos: [],
    resultados: [],
    yo: null,
    vista: "dash",
    sesion: null,
    ambId: null,
    ejId: null,
    usuarios: [],
  };

  const mk = (nombre, defs) => {
    const a = { id: uid(), nombre };
    s.ambientes.push(a);
    defs.forEach(([num, ini, fin, est, st]) => {
      const e = { id: uid(), ambId: a.id, num, inicio: ini, fin, estado: est };
      s.ejecuciones.push(e);
      importarCatalogo(s, e.id, CATALOGO_INICIAL);
      s.casos
        .filter((c) => c.ejId === e.id)
        .forEach((c, i) => {
          const x = (st && st[i]) || "Pendiente";
          if (x === "Pendiente") return;
          c.estado = x;
          c.tester = testers[i % testers.length];
          c.fecha = `${ini} 10:${String(10 + i)}`;
          s.resultados.push({
            id: uid(),
            ejId: e.id,
            casoId: c.casoId,
            de: "Pendiente",
            estado: x,
            tester: c.tester,
            fecha: c.fecha,
            comentarios: "",
            ticket: x === "Fallido" ? "BUG-" + (100 + i) : "",
            evidencia: "",
          });
        });
    });
    return a;
  };

  const dev = mk("DEV", [
    [2, "2026-10-15", "2026-10-20", "Finalizado", ["OK", "OK", "Fallido", "OK", "Bloqueado", "OK", "OK"]],
    [3, "2026-10-28", "2026-11-02", "Finalizado", ["OK", "OK", "OK", "Fallido", "OK", "OK", "Pendiente"]],
    [4, "2026-11-06", "", "En curso", ["OK", "OK", "Pendiente", "Fallido"]],
  ]);
  mk("BETA", [[1, "2026-11-03", "", "En curso", ["OK", "OK", "OK", "Bloqueado", "Pendiente"]]]);
  mk("PROD", [[1, "2026-11-04", "", "En curso", ["OK", "Fallido", "Pendiente"]]]);

  const pw = { Líder: "Lider123", Tester: "Tester123", Jefatura: "Jefe123" };
  const us = [
    ["Mina Farouk", "Líder", "mina@smoke.cl"],
    ["Leo Marchetti", "Tester", "leo@smoke.cl"],
    ["Priya Nair", "Tester", "priya@smoke.cl"],
    ["Aisha Rahman", "Tester", "aisha@smoke.cl"],
    ["Daniel Okafor", "Tester", "daniel@smoke.cl"],
    ["Andrés Vega", "Jefatura", "andres@smoke.cl"],
  ];
  s.usuarios = await Promise.all(
    us.map(async ([nombre, rol, email]) => ({
      id: uid(),
      nombre,
      rol,
      email,
      hash: await sha256(pw[rol]),
    }))
  );

  s.ambId = dev.id;
  s.ejId = s.ejecuciones.find((e) => e.ambId === dev.id && e.num === 4).id;
  return s;
}


