import React, { useState, useEffect } from "react";
import { ESTADOS, SEVS, COL, ahora, hoy, fmtFecha, uid, sha256, badgeEstado } from "./utils/helpers";
import { crearDatosIniciales, importarCatalogo } from "./data/seedData";
import { api, getStoredUser, clearSession } from "./api";

const STORAGE_KEY = "smoke-tracker-v4";

const MENU_VISTAS = [
    { id: "dash", label: "Dashboard", icon: "bi-speedometer2" },
    { id: "mio", label: "Mi avance", icon: "bi-person-check" },
    { id: "grilla", label: "Grilla de ejecución", icon: "bi-table" },
    { id: "hist", label: "Historial de auditoría", icon: "bi-clock-history" },
    { id: "usuarios", label: "Gestión de usuarios", icon: "bi-people" },
];

const PERMISOS_ROL = {
    Líder: ["dash", "mio", "grilla", "hist", "usuarios"],
    Tester: ["mio", "grilla", "dash", "hist"],
    Jefatura: ["dash", "hist"],
};

function SelectSimple({ valor, alCambiar, opciones, placeholder }) {
    const [abierto, setAbierto] = useState(false);
    const actual = opciones.find((op) => op.value === valor);

    return (
        <div className="position-relative">
            <button
                type="button"
                className="form-select text-start text-truncate"
                onClick={() => setAbierto((prev) => !prev)}
                onBlur={() => setTimeout(() => setAbierto(false), 150)}
            >
                {actual ? actual.label : placeholder}
            </button>

            {abierto && (
                <div
                    className="dropdown-menu show w-100 shadow mt-1 py-1"
                    style={{ maxHeight: "210px", overflowY: "auto", zIndex: 1050 }}
                >
                    <button
                        type="button"
                        className={`dropdown-item small ${valor === "" ? "active" : ""}`}
                        onMouseDown={() => {
                            alCambiar("");
                            setAbierto(false);
                        }}
                    >
                        {placeholder}
                    </button>
                    {opciones.map((op) => (
                        <button
                            key={op.value}
                            type="button"
                            className={`dropdown-item small ${valor === op.value ? "active" : ""}`}
                            onMouseDown={() => {
                                alCambiar(op.value);
                                setAbierto(false);
                            }}
                        >
                            {op.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export default function App() {
    const [datos, setDatos] = useState(null);
    const [tema, setTema] = useState(() => localStorage.getItem("smoke-theme") || "dark");
    const [alertasAbiertas, setAlertasAbiertas] = useState(false);
    const [notificacionesApi, setNotificacionesApi] = useState([]);
    const [ejecucionesAbiertas, setEjecucionesAbiertas] = useState(false);
    const [ambientesAbiertos, setAmbientesAbiertos] = useState(false);
    const [alertaFlotante, setAlertaFlotante] = useState(null);
    const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

    // Login
    const [emailLogin, setEmailLogin] = useState("");
    const [passLogin, setPassLogin] = useState("");
    const [errorLogin, setErrorLogin] = useState("");

    // Filtros Grilla
    const [busqueda, setBusqueda] = useState("");
    const [filtroMod, setFiltroMod] = useState("");
    const [filtroSev, setFiltroSev] = useState("");
    const [filtroEst, setFiltroEst] = useState("");
    const [filtroTester, setFiltroTester] = useState("");
    const [filtroFecha, setFiltroFecha] = useState("");

    // Modales
    const [modalAmb, setModalAmb] = useState(false);
    const [nombreNuevoAmb, setNombreNuevoAmb] = useState("");
    const [modulosAbiertos, setModulosAbiertos] = useState(false);
    const [modalNuevaEj, setModalNuevaEj] = useState(false);
    const [opcionNuevaEj, setOpcionNuevaEj] = useState("catalogo");
    const [modalFinEj, setModalFinEj] = useState(false);
    const [confirmacion, setConfirmacion] = useState(null);
    const [evidenciaPreview, setEvidenciaPreview] = useState(null);
    const [casoHistorial, setCasoHistorial] = useState(null);

    const [modalCaso, setModalCaso] = useState(false);
    const [nuevoCaso, setNuevoCaso] = useState({
        id: "",
        modulo: "",
        escenario: "",
        severidad: "BLOCKER",
        enCatalogo: true,
    });

    const [casoEditando, setCasoEditando] = useState(null);
    const [formEjecucion, setFormEjecucion] = useState({
        tester: "",
        estado: "Pendiente",
        comentarios: "",
        ticket: "",
        evidencia: "",
        evidenciaUrl: "",
    });
    const [errorEvidencia, setErrorEvidencia] = useState("");
    const [archivoEvidencia, setArchivoEvidencia] = useState(null);

    // Nuevo usuario
    const [nuevoUsuario, setNuevoUsuario] = useState({ nombre: "", email: "", rol: "Tester", pass: "" });

    function mostrarAlerta(mensaje, tipo = "warning", titulo = "Atención") {
        setAlertaFlotante({ mensaje, tipo, titulo });
        setTimeout(() => {
            setAlertaFlotante((actual) => (actual?.mensaje === mensaje ? null : actual));
        }, 4500);
    }

    // Trae todos los datos desde el backend de Django en lugar de usar localStorage
    async function cargarDesdeBackend(user, vistaActual) {
        const [usuarios, ambientes, escenarios, ejecucionesRaw, resultadosRaw, auditoriaRaw] =
            await Promise.all([
                api.getUsuarios(),
                api.getAmbientes(),
                api.getEscenarios(),
                api.getEjecuciones(),
                api.getResultados(),
                api.getAuditoria(),
            ]);

        const ejecuciones = ejecucionesRaw.map((e) => {
            const rawInicio = e.inicio || e.fecha_inicio || "";
            const rawFin = e.fin || e.fecha_fin || "";
            return {
                id: e.id,
                ambId: e.ambiente,
                num: e.numero,
                inicio: rawInicio ? String(rawInicio).slice(0, 10) : "",
                fin: rawFin ? String(rawFin).slice(0, 10) : "",
                estado: e.estado,
            };
        });

        const mapaEvidenciasPorNombre = new Map();
        const mapaUltimaEvidencia = new Map();

        resultadosRaw.forEach((r) => {
            const codigo = r.codigo_caso || r.codigo_escenario || "";
            const listaEv = Array.isArray(r.evidencias) ? r.evidencias : [];
            listaEv.forEach((ev) => {
                const rawUrl = ev?.archivo || "";
                if (!rawUrl) return;
                const url = rawUrl.startsWith("http") ? rawUrl : `http://127.0.0.1:8000${rawUrl}`;
                const nombre = ev?.nombre_original || rawUrl.split("/").pop() || "";
                if (nombre) {
                    mapaEvidenciasPorNombre.set(`${r.ejecucion}|${codigo}|${nombre}`, url);
                }
                mapaUltimaEvidencia.set(`${r.ejecucion}|${codigo}`, { url, nombre });
            });
        });

        const casos = resultadosRaw.map((r) => {
            const ultimaEv = Array.isArray(r.evidencias) && r.evidencias.length
                ? r.evidencias[r.evidencias.length - 1]
                : null;
            const rawUrl = ultimaEv?.archivo || "";
            const evidenciaUrl = rawUrl
                ? rawUrl.startsWith("http")
                    ? rawUrl
                    : `http://127.0.0.1:8000${rawUrl}`
                : "";
            return {
                resultadoId: r.id,
                ejId: r.ejecucion,
                casoId: r.codigo_caso || r.codigo_escenario || "",
                modulo: r.modulo || "General",
                escenario: r.escenario || r.descripcion_escenario || "",
                severidad: r.severidad || "MAJOR",
                tester: r.tester_nombre || "",
                estado: r.estado,
                fecha: (r.fecha_ejecucion || r.fecha_actualizacion || "").slice(0, 16).replace("T", " "),
                comentarios: r.comentarios || "",
                ticket: r.ticket || "",
                evidenciaUrl,
                evidenciaNombre: ultimaEv?.nombre_original || rawUrl.split("/").pop() || "",
            };
        });

        const resultados = auditoriaRaw.map((a) => {
            const codigo = a.codigo_caso || "";
            const evNombre = a.evidencia_nombre || "";
            const evUrl = evNombre
                ? mapaEvidenciasPorNombre.get(`${a.ejecucion}|${codigo}|${evNombre}`) ||
                  mapaUltimaEvidencia.get(`${a.ejecucion}|${codigo}`)?.url ||
                  ""
                : "";
            return {
                id: a.id,
                ejId: a.ejecucion,
                casoId: codigo,
                de: a.estado_anterior || "Pendiente",
                estado: a.estado_nuevo || "",
                tester: a.tester || "",
                actor: a.actor_nombre || "",
                fecha: a.fecha ? a.fecha.slice(0, 16).replace("T", " ") : "",
                comentarios: a.comentarios || "",
                ticket: a.ticket || "",
                evidencia: evNombre,
                evidenciaUrl: evUrl,
            };
        });

        const primerAmb = ambientes[0]?.id || null;
        const primeraEj = ejecuciones.find((e) => e.ambId === primerAmb)?.id || ejecuciones[0]?.id || null;

        return {
            testers: usuarios.filter((u) => u.rol !== "Jefatura").map((u) => u.nombre),
            catalogo: escenarios.map((c) => ({
                id: c.codigo,
                modulo: c.modulo,
                escenario: c.escenario || c.descripcion || "",
                severidad: c.severidad,
            })),
            ambientes,
            ejecuciones,
            casos,
            resultados,
            usuarios,
            yo: user.nombre,
            sesion: user.id,
            vista: vistaActual || PERMISOS_ROL[user.rol]?.[0] || "dash",
            ambId: primerAmb,
            ejId: primeraEj,
            alertasLeidas: [],
        };
    }

    // Al abrir o recargar la página, trae todo desde MySQL si ya hay sesión con token
    useEffect(() => {
        async function cargar() {
            const userGuardado = getStoredUser();
            if (userGuardado && localStorage.getItem("st_access")) {
                try {
                    const datosReales = await cargarDesdeBackend(userGuardado);
                    setDatos(datosReales);
                    return;
                } catch {
                    clearSession();
                }
            }
            const inicial = await crearDatosIniciales();
            inicial.sesion = null;
            inicial.alertasLeidas = [];
            setDatos(inicial);
        }
        cargar();
    }, []);

    useEffect(() => {
        document.documentElement.setAttribute("data-bs-theme", tema);
        localStorage.setItem("smoke-theme", tema);
    }, [tema]);

    // Cargar notificaciones desde Django cada vez que hay sesión o cambian los resultados
    useEffect(() => {
        if (!datos?.sesion) {
            setNotificacionesApi([]);
            return;
        }
        api.getNotificaciones()
            .then((lista) => setNotificacionesApi(Array.isArray(lista) ? lista : []))
            .catch(() => { });
    }, [datos?.sesion, datos?.resultados]);

    function guardarDatos(nuevosDatos) {
        setDatos({ ...nuevosDatos });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(nuevosDatos));
    }

    if (!datos) {
        return <div className="p-5 text-center">Cargando Smoke Test Tracker...</div>;
    }

    const usuarioActual = datos.usuarios.find((u) => u.id === datos.sesion);

    // Login conectado a Django con JWT
    async function manejarLogin(e) {
        e.preventDefault();
        try {
            const user = await api.login(emailLogin.trim(), passLogin);
            const datosReales = await cargarDesdeBackend(user);
            setErrorLogin("");
            setPassLogin("");
            setDatos(datosReales);
        } catch (err) {
            setErrorLogin(err.message || "Email o contraseña incorrectos.");
        }
    }

    function cerrarSesion() {
        clearSession();
        setNotificacionesApi([]);
        setAlertasAbiertas(false);
        setEjecucionesAbiertas(false);
        setAmbientesAbiertos(false);
        setMenuMovilAbierto(false);
        guardarDatos({ ...datos, sesion: null, yo: null });
    }

    if (!usuarioActual) {
        return (
            <div className="stt-login-bg min-vh-100 d-flex align-items-center justify-content-center p-3 text-white">
                <div className="stt-login-card p-4 p-sm-5 w-100" style={{ maxWidth: "420px" }}>
                    <div className="text-center mb-4">
                        <div className="stt-login-icon mb-3 shadow-sm">
                            <i className="bi bi-terminal-fill"></i>
                        </div>
                        <h4 className="fw-bold mb-1">Smoke Test Tracker</h4>
                        <p className="text-white-50 small mb-0">
                            Control de ejecuciones y auditoría QA
                        </p>
                    </div>

                    <form onSubmit={manejarLogin}>
                        <div className="mb-3">
                            <label className="form-label small text-white-50">Correo electrónico</label>
                            <input
                                type="email"
                                className="form-control stt-login-input"
                                placeholder="nombre@smoketest.cl"
                                value={emailLogin}
                                onChange={(e) => setEmailLogin(e.target.value)}
                                required
                            />
                        </div>

                        <div className="mb-3">
                            <label className="form-label small text-white-50">Contraseña</label>
                            <input
                                type="password"
                                className="form-control stt-login-input"
                                placeholder="••••••••"
                                value={passLogin}
                                onChange={(e) => setPassLogin(e.target.value)}
                                required
                            />
                        </div>

                        {errorLogin && (
                            <div className="alert alert-danger py-2 small border-0 mb-3">
                                <i className="bi bi-exclamation-circle me-2"></i>
                                {errorLogin}
                            </div>
                        )}

                        <button type="submit" className="btn btn-primary w-100 py-2 fw-semibold rounded-3 mt-1">
                            Ingresar
                        </button>
                    </form>

                    <div className="mt-4 pt-3 border-top border-secondary border-opacity-25">
                        <div className="text-center text-white-50 mb-2" style={{ fontSize: "0.75rem" }}>
                            Acceso rápido (demo)
                        </div>
                        <div className="d-flex justify-content-center gap-2 flex-wrap">
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-light border-opacity-25 rounded-pill px-3"
                                style={{ fontSize: "0.75rem" }}
                                onClick={() => {
                                    setEmailLogin("lider@smoketest.cl");
                                    setPassLogin("123456");
                                }}
                            >
                                Líder
                            </button>
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-light border-opacity-25 rounded-pill px-3"
                                style={{ fontSize: "0.75rem" }}
                                onClick={() => {
                                    setEmailLogin("tester@smoketest.cl");
                                    setPassLogin("123456");
                                }}
                            >
                                Tester
                            </button>
                            <button
                                type="button"
                                className="btn btn-sm btn-outline-light border-opacity-25 rounded-pill px-3"
                                style={{ fontSize: "0.75rem" }}
                                onClick={() => {
                                    setEmailLogin("jefatura@smoketest.cl");
                                    setPassLogin("123456");
                                }}
                            >
                                Jefatura
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // --- CONTEXTO ACTUAL ---
    const esLider = usuarioActual.rol === "Líder";
    const puedeEditar = usuarioActual.rol !== "Jefatura";
    const ambienteActual = datos.ambientes.find((a) => a.id === datos.ambId)?.nombre || "Ambiente";
    const ejecucionesAmb = datos.ejecuciones
        .filter((e) => e.ambId === datos.ambId)
        .sort((a, b) => b.num - a.num);
    const ejecucionActual = datos.ejecuciones.find((e) => e.id === datos.ejId) || ejecucionesAmb[0];
    const ejecucionEnCurso = ejecucionesAmb.find((e) => e.estado === "En curso");
    const bloqueada = ejecucionActual?.estado === "Finalizado";
    const casosActuales = datos.casos.filter((c) => c.ejId === ejecucionActual?.id);

    function textoFechaEjecucion(ej) {
        if (!ej) return "";
        if (ej.estado === "En curso") {
            return ej.inicio ? `Inicio: ${fmtFecha(ej.inicio)}` : "En curso";
        }
        if (ej.inicio && ej.fin) {
            return `${fmtFecha(ej.inicio)} a ${fmtFecha(ej.fin)}`;
        }
        if (ej.inicio) {
            return `Inicio: ${fmtFecha(ej.inicio)}`;
        }
        return "Finalizado";
    }

    // Métricas generales
    const total = casosActuales.length;
    const okCount = casosActuales.filter((c) => c.estado === "OK").length;
    const koCount = casosActuales.filter((c) => c.estado === "Fallido").length;
    const blCount = casosActuales.filter((c) => c.estado === "Bloqueado").length;
    const peCount = casosActuales.filter((c) => c.estado === "Pendiente").length;
    const ejecutados = total - peCount;
    const pctAprobado = total ? Math.round((okCount / total) * 100) : 0;

    // Gráfico circular (conic-gradient)
    let acumulado = 0;
    const segmentosDona = ESTADOS.map((est) => {
        const cant = casosActuales.filter((c) => c.estado === est).length;
        const porcentaje = total ? (cant / total) * 100 : 0;
        const tramo = `${COL[est]} ${acumulado}% ${acumulado + porcentaje}%`;
        acumulado += porcentaje;
        return tramo;
    }).join(", ");

    // Alertas de auditoría (conectadas a Django)
    const alertasGlobales = notificacionesApi.map((n) => {
        const aud = n.auditoria || {};
        const ej = datos.ejecuciones.find((e) => e.id === aud.ejecucion);
        const amb = datos.ambientes.find((a) => a.id === ej?.ambId);
        return {
            id: n.id,
            casoId: aud.codigo_caso || "",
            de: aud.estado_anterior || "Pendiente",
            estado: aud.estado_nuevo || "",
            actor: aud.actor_nombre || aud.tester || "",
            tester: aud.tester || "",
            comentarios: aud.comentarios || "",
            fecha: aud.fecha ? aud.fecha.slice(0, 16).replace("T", " ") : "",
            ambNombre: amb?.nombre || "Ambiente",
            ejNum: ej?.num || aud.ejecucion || "",
            leida: Boolean(n.leida),
        };
    });
    const alertasSinLeer = alertasGlobales.filter((a) => !a.leida).length;

    async function marcarAlertasComoLeidas() {
        try {
            await api.marcarTodasLeidas();
            setNotificacionesApi((prev) => prev.map((n) => ({ ...n, leida: true })));
        } catch (err) {
            mostrarAlerta(err.message || "Error al marcar notificaciones.", "danger", "Error");
        }
    }

    async function marcarUnaAlertaComoLeida(id) {
        try {
            await api.marcarNotificacionLeida(id);
            setNotificacionesApi((prev) =>
                prev.map((n) => (n.id === id ? { ...n, leida: true } : n))
            );
        } catch (err) {
            console.error(err);
        }
    }

    function renderDetalleAlerta(alerta) {
        const quien = alerta.actor || alerta.tester || "Sistema";
        if (alerta.comentarios?.startsWith("Creó el caso de prueba")) {
            return (
                <>
                    <strong>{quien}</strong> creó el caso <code>{alerta.casoId}</code>
                </>
            );
        }
        if (alerta.comentarios?.startsWith("Eliminó el caso de prueba") || alerta.estado === "Eliminado") {
            return (
                <>
                    <strong>{quien}</strong> eliminó el caso <code>{alerta.casoId}</code>
                </>
            );
        }
        if (alerta.de === alerta.estado && alerta.tester) {
            return (
                <>
                    <strong>{quien}</strong> editó/asignó <code>{alerta.casoId}</code> a <strong>{alerta.tester}</strong>
                </>
            );
        }
        if (alerta.de === alerta.estado) {
            return (
                <>
                    <strong>{quien}</strong> editó el caso <code>{alerta.casoId}</code>
                </>
            );
        }
        const colorEstado =
            alerta.estado === "OK"
                ? COL.OK
                : alerta.estado === "Fallido"
                    ? COL.Fallido
                    : alerta.estado === "Bloqueado"
                        ? COL.Bloqueado
                        : undefined;
        return (
            <>
                <strong>{quien}</strong> marcó <code>{alerta.casoId}</code> como{" "}
                <strong style={colorEstado ? { color: colorEstado } : undefined}>{alerta.estado}</strong>
            </>
        );
    }

    // --- ACCIONES ---
    function cambiarAmbiente(nuevoAmbId) {
        const ejs = datos.ejecuciones.filter((e) => e.ambId === nuevoAmbId).sort((a, b) => b.num - a.num);
        setEjecucionesAbiertas(false);
        setAmbientesAbiertos(false);
        guardarDatos({ ...datos, ambId: nuevoAmbId, ejId: ejs[0]?.id });
    }

    // Crear ambiente en MySQL
    async function crearAmbiente(importar) {
        const nombre = nombreNuevoAmb.trim();
        if (!nombre) return mostrarAlerta("Ingresa un nombre para el ambiente.", "warning", "Campo requerido");

        try {
            const nuevoAmb = await api.crearAmbiente({ nombre });
            const nuevaEj = await api.crearEjecucion({
                ambiente: nuevoAmb.id,
                origen: importar ? "catalogo" : "vacia",
                importar_catalogo: importar,
            });

            const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
            setDatos({
                ...datosReales,
                ambId: nuevoAmb.id,
                ejId: nuevaEj.id,
            });

            setModalAmb(false);
            setNombreNuevoAmb("");
            mostrarAlerta(`Ambiente "${nombre}" creado en la base de datos.`, "success", "Listo");
        } catch (err) {
            mostrarAlerta(err.message || "Error al crear el ambiente.", "danger", "Error");
        }
    }

    // Crear nueva ejecución en MySQL
    async function confirmarNuevaEjecucion() {
        if (!esLider) return;

        try {
            const enCurso = ejecucionesAmb.find((e) => e.estado === "En curso");
            if (enCurso) {
                await api.finalizarEjecucion(enCurso.id);
            }

            const nueva = await api.crearEjecucion({
                ambiente: datos.ambId,
                origen: opcionNuevaEj,
            });

            const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
            setDatos({
                ...datosReales,
                ambId: datos.ambId,
                ejId: nueva.id,
            });

            setModalNuevaEj(false);
            mostrarAlerta(`Ejecución #${nueva.numero || ""} creada en la base de datos.`, "success", "Listo");
        } catch (err) {
            mostrarAlerta(err.message || "Error al crear la nueva ejecución.", "danger", "Error");
        }
    }

    // Finalizar ejecución en MySQL
    async function finalizarEjecucionActual() {
        if (!esLider || !ejecucionActual || ejecucionActual.estado === "Finalizado") return;

        try {
            await api.finalizarEjecucion(ejecucionActual.id);

            const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
            setDatos({
                ...datosReales,
                ambId: datos.ambId,
                ejId: ejecucionActual.id,
            });

            setModalFinEj(false);
            mostrarAlerta(
                `La Ejecución #${ejecucionActual.num} fue finalizada y bloqueada en modo solo lectura.`,
                "success",
                "Ejecución finalizada"
            );
        } catch (err) {
            mostrarAlerta(err.message || "Error al finalizar la ejecución.", "danger", "Error");
        }
    }

    // Guardar nuevo caso en MySQL
    async function guardarNuevoCaso(e) {
        e.preventDefault();
        if (bloqueada) return;
        const idLimpio = nuevoCaso.id.trim();
        const moduloLimpio = nuevoCaso.modulo.trim();
        const escenarioLimpio = nuevoCaso.escenario.trim();

        if (!idLimpio || !moduloLimpio || !escenarioLimpio) {
            return mostrarAlerta("Completa todos los campos obligatorios (ID, Módulo y Escenario).", "warning", "Datos incompletos");
        }
        if (!/^\d+$/.test(idLimpio)) {
            return mostrarAlerta("El ID debe contener solo números.", "warning", "ID inválido");
        }

        try {
            if (nuevoCaso.enCatalogo) {
                try {
                    await api.crearEscenario({
                        codigo: idLimpio,
                        modulo: moduloLimpio,
                        escenario: escenarioLimpio,
                        severidad: nuevoCaso.severidad,
                    });
                } catch {
                    // Si ya existía en el catálogo maestro, continúa para agregarlo a la ejecución
                }
            }

            await api.crearResultado({
                ejecucion: ejecucionActual.id,
                codigo_caso: idLimpio,
                modulo: moduloLimpio,
                escenario: escenarioLimpio,
                severidad: nuevoCaso.severidad,
                estado: "Pendiente",
            });

            const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
            setDatos({
                ...datosReales,
                ambId: datos.ambId,
                ejId: datos.ejId,
            });

            setNuevoCaso({ id: "", modulo: "", escenario: "", severidad: "BLOCKER", enCatalogo: true });
            setModulosAbiertos(false);
            setModalCaso(false);
            mostrarAlerta(`Caso ${idLimpio} creado en la base de datos.`, "success", "Caso creado");
        } catch (err) {
            mostrarAlerta(err.message || "Error al crear el caso en el backend.", "danger", "Error");
        }
    }

    // Eliminar caso en MySQL
    function eliminarCaso(caso) {
        if (!esLider || bloqueada) return;
        setConfirmacion({
            titulo: `Eliminar caso ${caso.casoId}`,
            mensaje: `¿Seguro que deseas eliminar "${caso.escenario}" de esta ejecución?`,
            alConfirmar: async () => {
                try {
                    await api.eliminarResultado(caso.resultadoId);
                    const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
                    setDatos({
                        ...datosReales,
                        ambId: datos.ambId,
                        ejId: datos.ejId,
                    });
                    mostrarAlerta(`Caso ${caso.casoId} eliminado de la base de datos.`, "success", "Caso eliminado");
                } catch (err) {
                    mostrarAlerta(err.message || "Error al eliminar el caso.", "danger", "Error");
                }
            },
        });
    }

    function abrirModalEjecucion(caso) {
        if (!puedeEditar) return;
        setErrorEvidencia("");
        setArchivoEvidencia(null);
        setCasoEditando(caso);
        setFormEjecucion({
            tester: caso.tester || usuarioActual.nombre,
            estado: caso.estado,
            comentarios: caso.comentarios || "",
            ticket: caso.ticket || "",
            evidencia: caso.evidenciaNombre || "",
            evidenciaUrl: caso.evidenciaUrl || "",
        });
    }

    // Guardar resultado y evidencia del caso en MySQL
    async function guardarResultadoCaso(e) {
        e.preventDefault();
        if (formEjecucion.estado === "Fallido") {
            if (!formEjecucion.evidencia.trim() && !archivoEvidencia) {
                setErrorEvidencia("Evidencia obligatoria para marcar un caso como Fallido.");
                return mostrarAlerta(
                    "Evidencia obligatoria: adjunta un archivo PNG, JPG o PDF.",
                    "danger",
                    "Evidencia requerida"
                );
            }
            if (!formEjecucion.comentarios.trim()) {
                return mostrarAlerta(
                    "Para estado Fallido debes ingresar un comentario explicando el error.",
                    "danger",
                    "Comentario requerido"
                );
            }
        }

        try {
            const testerSeleccionado = datos.usuarios.find(
                (u) => u.nombre === formEjecucion.tester
            );

            await api.actualizarResultado(casoEditando.resultadoId, {
                tester: testerSeleccionado ? testerSeleccionado.id : null,
                estado: formEjecucion.estado,
                comentarios: formEjecucion.comentarios,
                ticket: formEjecucion.ticket,
            });

            if (archivoEvidencia) {
                await api.subirEvidencia(casoEditando.resultadoId, archivoEvidencia);
            }

            const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
            setDatos({
                ...datosReales,
                ambId: datos.ambId,
                ejId: datos.ejId,
            });

            setCasoEditando(null);
            setArchivoEvidencia(null);
            setErrorEvidencia("");
            mostrarAlerta(`Caso ${casoEditando.casoId} actualizado en la base de datos.`, "success", "Guardado");
        } catch (err) {
            mostrarAlerta(err.message || "Error al guardar el resultado.", "danger", "Error");
        }
    }

    // Crear usuario en MySQL
    async function agregarUsuario(e) {
        e.preventDefault();
        if (!nuevoUsuario.nombre.trim() || !nuevoUsuario.email.trim() || nuevoUsuario.pass.length < 6) {
            return mostrarAlerta(
                "Verifica nombre, email y contraseña (mínimo 6 caracteres).",
                "warning",
                "Datos inválidos"
            );
        }

        try {
            await api.crearUsuario({
                nombre: nuevoUsuario.nombre.trim(),
                email: nuevoUsuario.email.trim().toLowerCase(),
                rol: nuevoUsuario.rol,
                password: nuevoUsuario.pass,
            });

            const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
            setDatos({
                ...datosReales,
                ambId: datos.ambId,
                ejId: datos.ejId,
            });

            setNuevoUsuario({ nombre: "", email: "", rol: "Tester", pass: "" });
            mostrarAlerta(`Usuario "${nuevoUsuario.nombre.trim()}" creado en la base de datos.`, "success", "Cuenta creada");
        } catch (err) {
            mostrarAlerta(err.message || "Error al crear el usuario.", "danger", "Error");
        }
    }

    // Eliminar usuario en MySQL
    function borrarUsuario(usuario) {
        if (usuario.id === usuarioActual.id) return;
        setConfirmacion({
            titulo: "Eliminar usuario",
            mensaje: `¿Seguro que deseas eliminar la cuenta de ${usuario.nombre} (${usuario.email})?`,
            alConfirmar: async () => {
                try {
                    await api.eliminarUsuario(usuario.id);
                    const datosReales = await cargarDesdeBackend(usuarioActual, datos.vista);
                    setDatos({
                        ...datosReales,
                        ambId: datos.ambId,
                        ejId: datos.ejId,
                    });
                    mostrarAlerta(`Usuario "${usuario.nombre}" eliminado de la base de datos.`, "success", "Cuenta eliminada");
                } catch (err) {
                    mostrarAlerta(err.message || "Error al eliminar el usuario.", "danger", "Error");
                }
            },
        });
    }

    // Opciones de testers y casos filtrados en Grilla
    const testersDisponibles = [
        ...new Set([
            ...datos.usuarios.filter((u) => u.rol !== "Jefatura").map((u) => u.nombre),
            ...casosActuales.map((c) => c.tester).filter(Boolean),
        ]),
    ];

    const casosFiltrados = casosActuales.filter((c) => {
        const q = busqueda.toLowerCase();
        const coincideTexto = !q || [c.casoId, c.modulo, c.escenario].join(" ").toLowerCase().includes(q);
        const coincideMod = !filtroMod || c.modulo === filtroMod;
        const coincideSev = !filtroSev || c.severidad === filtroSev;
        const coincideEst = !filtroEst || c.estado === filtroEst;
        const coincideTester =
            !filtroTester || (filtroTester === "__SIN_ASIGNAR__" ? !c.tester : c.tester === filtroTester);
        const coincideFecha = !filtroFecha || (c.fecha && c.fecha.slice(0, 10) === filtroFecha);
        return coincideTexto && coincideMod && coincideSev && coincideEst && coincideTester && coincideFecha;
    });

    // Historial del caso entre ciclos (HU09 / RF13)
    const evolucionCaso = casoHistorial
        ? (() => {
            const registros = datos.casos
                .filter((c) => c.casoId === casoHistorial.casoId)
                .map((c) => {
                    const ej = datos.ejecuciones.find((e) => e.id === c.ejId);
                    const amb = datos.ambientes.find((a) => a.id === ej?.ambId);
                    const ultimoLog = [...datos.resultados]
                        .reverse()
                        .find((r) => r.ejId === c.ejId && r.casoId === c.casoId);
                    return {
                        ejId: c.ejId,
                        ambId: ej?.ambId || "",
                        ambNombre: amb?.nombre || "—",
                        ejNum: ej?.num || 0,
                        ejEstado: ej?.estado || "",
                        fecha: c.fecha || ej?.inicio || "—",
                        estado: c.estado,
                        tester: c.tester || "Sin asignar",
                        evidencia: c.evidenciaNombre || ultimoLog?.evidencia || "—",
                        evidenciaUrl: c.evidenciaUrl || ultimoLog?.evidenciaUrl || "",
                        comentarios: ultimoLog?.comentarios || "",
                    };
                })
                .sort((a, b) => (a.ambNombre === b.ambNombre ? a.ejNum - b.ejNum : a.ambNombre.localeCompare(b.ambNombre)));

            const conMejora = registros.map((reg, idx) => {
                const anterior = idx > 0 && registros[idx - 1].ambId === reg.ambId ? registros[idx - 1] : null;
                return {
                    ...reg,
                    corregido: anterior?.estado === "Fallido" && reg.estado === "OK",
                };
            });

            return conMejora.reverse();
        })()
        : [];

    function exportarCSV() {
        if (!casosFiltrados.length) {
            return mostrarAlerta("No hay casos para exportar con los filtros actuales.", "warning", "Sin datos");
        }

        const encabezados = [
            "Ambiente",
            "Ejecucion",
            "Fecha ciclo",
            "ID Caso",
            "Modulo",
            "Escenario",
            "Severidad",
            "Estado",
            "Tester",
            "Fecha ejecucion",
        ];

        const escapar = (valor) => `"${String(valor ?? "").replace(/"/g, '""')}"`;

        const filas = casosFiltrados.map((c) => [
            ambienteActual,
            `#${ejecucionActual?.num || 1} (${ejecucionActual?.estado || ""})`,
            textoFechaEjecucion(ejecucionActual),
            c.casoId,
            c.modulo,
            c.escenario,
            c.severidad,
            c.estado,
            c.tester || "Sin asignar",
            c.fecha || "—",
        ]);

        const contenido =
            "\uFEFF" +
            [encabezados, ...filas].map((fila) => fila.map(escapar).join(";")).join("\n");

        const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement("a");
        enlace.href = url;
        enlace.download = `smoke-${ambienteActual.toLowerCase()}-ej${ejecucionActual?.num || 1}.csv`;
        enlace.click();
        URL.revokeObjectURL(url);

        mostrarAlerta(`Se exportaron ${casosFiltrados.length} casos a CSV.`, "success", "Exportación CSV");
    }

    function exportarPDF() {
        if (!casosFiltrados.length) {
            return mostrarAlerta("No hay casos para exportar con los filtros actuales.", "warning", "Sin datos");
        }

        const okFilt = casosFiltrados.filter((c) => c.estado === "OK").length;
        const koFilt = casosFiltrados.filter((c) => c.estado === "Fallido").length;
        const blFilt = casosFiltrados.filter((c) => c.estado === "Bloqueado").length;
        const peFilt = casosFiltrados.filter((c) => c.estado === "Pendiente").length;
        const pctFilt = Math.round((okFilt / casosFiltrados.length) * 100);

        const filasHtml = casosFiltrados
            .map(
                (c) => `
                <tr>
                    <td><strong>${c.estado}</strong></td>
                    <td><code>${c.casoId}</code></td>
                    <td>${c.modulo}</td>
                    <td>${c.escenario}</td>
                    <td>${c.severidad}</td>
                    <td>${c.tester || "Sin asignar"}</td>
                    <td>${c.fecha || "—"}</td>
                </tr>`
            )
            .join("");

        const html = `
            <!doctype html>
            <html lang="es">
            <head>
                <meta charset="utf-8" />
                <title>Acta Smoke Test - ${ambienteActual} #${ejecucionActual?.num || 1}</title>
                <style>
                    body { font-family: Arial, sans-serif; color: #111827; margin: 24px; font-size: 12px; }
                    h1 { font-size: 18px; margin: 0 0 4px 0; }
                    .meta { color: #4b5563; margin-bottom: 16px; }
                    .kpis { display: flex; gap: 12px; margin-bottom: 16px; }
                    .kpi { border: 1px solid #d1d5db; border-radius: 6px; padding: 8px 12px; flex: 1; }
                    .kpi small { color: #6b7280; display: block; }
                    .kpi strong { font-size: 15px; }
                    table { width: 100%; border-collapse: collapse; }
                    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
                    th { background: #f3f4f6; }
                    .footer { margin-top: 18px; font-size: 11px; color: #6b7280; }
                </style>
            </head>
            <body>
                <h1>Acta de Certificación - Smoke Test Tracker</h1>
                <div class="meta">
                    <strong>Ambiente:</strong> ${ambienteActual} &nbsp;|&nbsp;
                    <strong>Ejecución:</strong> #${ejecucionActual?.num || 1} (${ejecucionActual?.estado || ""}) &nbsp;|&nbsp;
                    <strong>Fecha ciclo:</strong> ${textoFechaEjecucion(ejecucionActual)} &nbsp;|&nbsp;
                    <strong>Generado por:</strong> ${usuarioActual.nombre} (${ahora()})
                </div>
                <div class="kpis">
                    <div class="kpi"><small>Casos exportados</small><strong>${casosFiltrados.length}</strong></div>
                    <div class="kpi"><small>Aprobados (OK)</small><strong>${okFilt} (${pctFilt}%)</strong></div>
                    <div class="kpi"><small>Fallidos</small><strong>${koFilt}</strong></div>
                    <div class="kpi"><small>Bloqueados</small><strong>${blFilt}</strong></div>
                    <div class="kpi"><small>Pendientes</small><strong>${peFilt}</strong></div>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>Estado</th>
                            <th>ID</th>
                            <th>Módulo</th>
                            <th>Escenario</th>
                            <th>Severidad</th>
                            <th>Tester</th>
                            <th>Fecha ejec.</th>
                        </tr>
                    </thead>
                    <tbody>${filasHtml}</tbody>
                </table>
                <div class="footer">Documento generado desde Smoke Test Tracker.</div>
            </body>
            </html>
        `;

        const ventana = window.open("", "_blank", "width=1000,height=700");
        if (!ventana) {
            return mostrarAlerta("Permite las ventanas emergentes para generar el PDF.", "warning", "Ventana bloqueada");
        }
        ventana.document.write(html);
        ventana.document.close();
        ventana.focus();
        ventana.print();
    }

    // Datos para Mi Avance
    const misCasosAsignados = casosActuales.filter((c) => c.tester === usuarioActual.nombre);
    const misCasosPendientes = misCasosAsignados.filter((c) => c.estado === "Pendiente");
    const misCasosRevisados = misCasosAsignados.filter((c) => c.estado !== "Pendiente");
    const misAprobados = misCasosAsignados.filter((c) => c.estado === "OK").length;
    const misIncidencias = misCasosAsignados.filter((c) => c.estado === "Fallido" || c.estado === "Bloqueado").length;
    const casosSinAsignar = casosActuales.filter((c) => !c.tester);
    const pctMiAvance = misCasosAsignados.length
        ? Math.round((misCasosRevisados.length / misCasosAsignados.length) * 100)
        : 0;
    const pctMisAprobados = misCasosAsignados.length
        ? Math.round((misAprobados / misCasosAsignados.length) * 100)
        : 0;

    const modulosUnicos = [...new Set(casosActuales.map((c) => c.modulo))];
    const logsEjecucion = datos.resultados.filter((r) => r.ejId === ejecucionActual?.id).reverse();
    const miActividadReciente = logsEjecucion.filter((r) => r.actor === usuarioActual.nombre);

    function renderEvidenciaLink(nombre, url) {
        if (!url) return nombre || "—";
        return (
            <button
                type="button"
                className="btn btn-link btn-sm p-0 text-decoration-none"
                onClick={() =>
                    setEvidenciaPreview({
                        url,
                        nombre: nombre && nombre !== "—" ? nombre : "Evidencia",
                    })
                }
            >
                <i className="bi bi-paperclip me-1"></i>
                {nombre && nombre !== "—" ? nombre : "Ver archivo"}
            </button>
        );
    }

    return (
        <div className="d-flex flex-column flex-md-row min-vh-100 w-100">
            {/* FONDO OSCURO EN CELULAR AL ABRIR EL MENÚ */}
            {menuMovilAbierto && (
                <div
                    className="d-md-none position-fixed top-0 start-0 w-100 h-100"
                    style={{ background: "rgba(0,0,0,0.5)", zIndex: 1040 }}
                    onClick={() => setMenuMovilAbierto(false)}
                ></div>
            )}

            {/* BARRA LATERAL */}
            <aside
                className={`stt-sidebar p-3 flex-column ${menuMovilAbierto
                    ? "d-flex position-fixed top-0 start-0 vh-100 overflow-y-auto"
                    : "d-none d-md-flex"
                    }`}
                style={menuMovilAbierto ? { zIndex: 1045, width: "260px" } : undefined}
            >
                <div className="d-flex justify-content-between align-items-start mb-3">
                    <div>
                        <h5 className="text-white fw-bold mb-0">Smoke Test Tracker</h5>
                        <small className="text-white-50">Plataforma interna de QA</small>
                    </div>
                    <button
                        type="button"
                        className="btn btn-sm btn-outline-light d-md-none"
                        onClick={() => setMenuMovilAbierto(false)}
                        title="Cerrar menú"
                    >
                        <i className="bi bi-x-lg"></i>
                    </button>
                </div>

                <div className="text-center border-top border-bottom border-secondary py-3 my-2">
                    <div
                        className="rounded-circle bg-white text-dark d-inline-flex align-items-center justify-content-center fw-bold fs-4 mb-2"
                        style={{ width: 56, height: 56 }}
                    >
                        {usuarioActual.nombre[0]}
                    </div>
                    <div className="text-white fw-semibold text-uppercase small">{usuarioActual.nombre}</div>
                    <div className="text-white-50 small">{usuarioActual.email}</div>
                    <span className="badge text-bg-primary mt-2">{usuarioActual.rol}</span>
                    <div className="mt-2">
                        <button className="btn btn-outline-light btn-sm" onClick={cerrarSesion}>
                            Cerrar sesión
                        </button>
                    </div>
                </div>

                <nav className="nav flex-column gap-1 mt-2">
                    {MENU_VISTAS.filter((m) => PERMISOS_ROL[usuarioActual.rol].includes(m.id)).map((item) => (
                        <button
                            key={item.id}
                            className={`nav-link d-flex align-items-center gap-2 ${datos.vista === item.id ? "active" : ""}`}
                            onClick={() => {
                                guardarDatos({ ...datos, vista: item.id });
                                setMenuMovilAbierto(false);
                            }}
                        >
                            <i className={`bi ${item.icon}`}></i>
                            {item.label}
                        </button>
                    ))}
                </nav>

                <div className="mt-auto pt-3 border-top border-secondary d-none d-md-block">
                    <small className="text-uppercase text-white-50 fw-semibold d-block mb-2">Actividad reciente</small>
                    {logsEjecucion.slice(0, 4).map((log) => (
                        <div key={log.id} className="small mb-2 text-white-50">
                            <strong className="text-white">{log.actor || log.tester || "Sistema"}</strong> → <code>{log.casoId}</code> ({log.estado})
                        </div>
                    ))}
                </div>
            </aside>

            {/* CONTENIDO PRINCIPAL */}
            <main className="flex-grow-1 bg-body-tertiary">
                <header className="bg-body border-bottom px-4 py-3 d-flex flex-wrap align-items-center gap-2 sticky-top">
                    <button
                        type="button"
                        className="btn btn-outline-secondary btn-sm d-md-none"
                        onClick={() => setMenuMovilAbierto(true)}
                        title="Abrir menú"
                    >
                        <i className="bi bi-list"></i>
                    </button>

                    <h4 className="mb-0 fw-bold me-auto">
                        {MENU_VISTAS.find((m) => m.id === datos.vista)?.label}
                    </h4>

                    {puedeEditar && (
                        <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={bloqueada}
                            title={
                                bloqueada
                                    ? "No se pueden crear casos en una ejecución finalizada"
                                    : "Crear nuevo caso en la ejecución actual"
                            }
                            onClick={() => !bloqueada && setModalCaso(true)}
                        >
                            + Nuevo caso
                        </button>
                    )}

                    {/* SELECTOR DESPLEGABLE DE AMBIENTES */}
                    <div className="position-relative">
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-2 fw-semibold"
                            onClick={() => {
                                setAmbientesAbiertos((prev) => !prev);
                                setEjecucionesAbiertas(false);
                                setAlertasAbiertas(false);
                            }}
                        >
                            <span>{ambienteActual}</span>
                            <i className="bi bi-chevron-down small"></i>
                        </button>

                        {ambientesAbiertos && (
                            <div
                                className="position-absolute start-0 mt-2 rounded-3 shadow-lg border bg-body py-1"
                                style={{ minWidth: "100%", zIndex: 1050 }}
                            >
                                {datos.ambientes.map((a) => {
                                    const activo = a.id === datos.ambId;
                                    return (
                                        <button
                                            key={a.id}
                                            type="button"
                                            className={`w-100 text-start px-3 py-2 border-0 bg-transparent small ${activo ? "fw-bold" : ""}`}
                                            style={{
                                                backgroundColor: activo ? "rgba(107, 147, 255, 0.14)" : undefined,
                                            }}
                                            onClick={() => {
                                                setAmbientesAbiertos(false);
                                                cambiarAmbiente(a.id);
                                            }}
                                        >
                                            {a.nombre}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {esLider && (
                        <button className="btn btn-outline-secondary btn-sm" onClick={() => setModalAmb(true)}>
                            + Ambiente
                        </button>
                    )}

                    {/* SELECTOR DESPLEGABLE DE EJECUCIONES CON FECHAS */}
                    <div className="position-relative">
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm d-flex align-items-center gap-2 fw-semibold"
                            onClick={() => {
                                setEjecucionesAbiertas((prev) => !prev);
                                setAmbientesAbiertos(false);
                                setAlertasAbiertas(false);
                            }}
                        >
                            <span>
                                Ejecución #{ejecucionActual?.num} ({ejecucionActual?.estado})
                            </span>
                            <i className="bi bi-chevron-down small"></i>
                        </button>

                        {ejecucionesAbiertas && (
                            <div
                                className="position-absolute mt-2 rounded-3 shadow-lg border bg-body py-1"
                                style={{
                                    left: 0,
                                    right: "auto",
                                    minWidth: "260px",
                                    maxWidth: "calc(100vw - 2rem)",
                                    zIndex: 1050,
                                }}
                            >
                                {ejecucionesAmb.map((ej) => {
                                    const activa = ej.id === ejecucionActual?.id;
                                    const enCurso = ej.estado === "En curso";
                                    return (
                                        <button
                                            key={ej.id}
                                            type="button"
                                            className={`w-100 text-start px-3 py-2 border-0 bg-transparent d-flex flex-wrap align-items-center gap-1 small ${activa ? "fw-bold" : ""}`}
                                            style={{
                                                backgroundColor: activa ? "rgba(107, 147, 255, 0.14)" : undefined,
                                            }}
                                            onClick={() => {
                                                setEjecucionesAbiertas(false);
                                                guardarDatos({ ...datos, ejId: ej.id });
                                            }}
                                        >
                                            <span>Ejecución #{ej.num}</span>
                                            <span className="text-body-secondary">|</span>
                                            <span className="text-body-secondary">{textoFechaEjecucion(ej)}</span>
                                            <span className="text-body-secondary">|</span>
                                            <span style={{ color: enCurso ? COL.OK : "var(--bs-secondary-color)" }}>
                                                {ej.estado}
                                            </span>
                                        </button>
                                    );
                                })}

                                {esLider && ejecucionActual?.estado === "En curso" && (
                                    <div className="border-top mt-1 pt-1">
                                        <button
                                            type="button"
                                            className="w-100 text-start px-3 py-2 border-0 bg-transparent small fw-semibold text-success d-flex align-items-center gap-2"
                                            onClick={() => {
                                                setEjecucionesAbiertas(false);
                                                setModalFinEj(true);
                                            }}
                                        >
                                            <i className="bi bi-check-lg"></i>
                                            <span>Finalizar ejecución #{ejecucionActual.num}</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {esLider && (
                        <button
                            className="btn btn-outline-primary btn-sm"
                            onClick={() => {
                                setOpcionNuevaEj("catalogo");
                                setModalNuevaEj(true);
                            }}
                        >
                            + Nueva ejecución
                        </button>
                    )}

                    <button
                        className="btn btn-outline-secondary btn-sm"
                        onClick={() => setTema(tema === "dark" ? "light" : "dark")}
                        title="Cambiar tema"
                    >
                        <i className={`bi ${tema === "dark" ? "bi-sun" : "bi-moon"}`}></i>
                    </button>

                    {/* CAMPANA DE ALERTAS DE AUDITORÍA */}
                    <div className="position-relative">
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm position-relative"
                            onClick={() => {
                                setAlertasAbiertas((prev) => !prev);
                                setAmbientesAbiertos(false);
                                setEjecucionesAbiertas(false);
                            }}
                            title="Alertas de auditoría"
                        >
                            <i className="bi bi-bell"></i>
                            {alertasSinLeer > 0 && (
                                <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill text-bg-danger">
                                    {alertasSinLeer}
                                </span>
                            )}
                        </button>

                        {alertasAbiertas && (
                            <div className="stt-alertas-panel shadow-lg">
                                <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom sticky-top bg-body">
                                    <strong>Alertas de auditoría</strong>
                                    <button
                                        type="button"
                                        className="btn btn-link btn-sm p-0 text-decoration-none"
                                        onClick={marcarAlertasComoLeidas}
                                    >
                                        Marcar como leídas
                                    </button>
                                </div>

                                {alertasGlobales.length ? (
                                    <div>
                                        {alertasGlobales.map((al) => {
                                            const bordeColor =
                                                al.estado === "Fallido"
                                                    ? COL.Fallido
                                                    : al.estado === "OK"
                                                        ? COL.OK
                                                        : al.estado === "Bloqueado"
                                                            ? COL.Bloqueado
                                                            : "transparent";
                                            return (
                                                <div
                                                    key={al.id}
                                                    className="px-3 py-2 border-bottom"
                                                    onClick={() => !al.leida && marcarUnaAlertaComoLeida(al.id)}
                                                    style={{
                                                        borderLeft: `3px solid ${bordeColor}`,
                                                        opacity: al.leida ? 0.65 : 1,
                                                        cursor: al.leida ? "default" : "pointer",
                                                    }}
                                                >
                                                    <div className="small">{renderDetalleAlerta(al)}</div>
                                                    <div className="text-body-secondary" style={{ fontSize: "0.78rem" }}>
                                                        {al.ambNombre}, ejecución #{al.ejNum}, {al.fecha}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="p-3 small text-body-secondary text-center">No hay alertas registradas.</div>
                                )}
                            </div>
                        )}
                    </div>
                </header>

                <div
                    className="container-fluid p-4"
                    onClick={() => {
                        if (alertasAbiertas) setAlertasAbiertas(false);
                        if (ejecucionesAbiertas) setEjecucionesAbiertas(false);
                        if (ambientesAbiertos) setAmbientesAbiertos(false);
                    }}
                >
                    {bloqueada && (
                        <div className="alert alert-warning py-2">
                            <i className="bi bi-lock-fill me-2"></i>
                            Ejecución finalizada: vista en modo solo lectura.
                        </div>
                    )}

                    {/* VISTA 1: DASHBOARD */}
                    {datos.vista === "dash" && (
                        <div className="d-grid gap-4">
                            <div className="row g-3">
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Total de casos</small>
                                            <h2 className="fw-bold mb-0">{total}</h2>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Avance (Aprobados)</small>
                                            <h2 className="fw-bold text-primary mb-0">{pctAprobado}%</h2>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Incidencias (Fallido / Bloq.)</small>
                                            <h2 className="fw-bold text-danger mb-0">{koCount + blCount}</h2>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Ejecutados</small>
                                            <h2 className="fw-bold mb-0">
                                                {ejecutados} de {total}
                                            </h2>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="row g-3">
                                <div className="col-lg-8">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <h5 className="card-title fw-bold mb-1">Avance por módulo</h5>
                                            <p className="text-body-secondary small mb-3">Distribución de estados y % aprobado</p>
                                            <div className="table-responsive">
                                                <table className="table align-middle mb-0">
                                                    <thead>
                                                        <tr>
                                                            <th>Módulo</th>
                                                            <th>Distribución</th>
                                                            <th>Total</th>
                                                            <th>Avance</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {modulosUnicos.map((mod) => {
                                                            const delMod = casosActuales.filter((c) => c.modulo === mod);
                                                            const okMod = delMod.filter((c) => c.estado === "OK").length;
                                                            const pctMod = Math.round((okMod / delMod.length) * 100);
                                                            return (
                                                                <tr key={mod}>
                                                                    <td className="fw-semibold">{mod}</td>
                                                                    <td style={{ width: "45%" }}>
                                                                        <div className="progress" style={{ height: 10 }}>
                                                                            <div className="progress-bar bg-success" style={{ width: `${pctMod}%` }}></div>
                                                                        </div>
                                                                    </td>
                                                                    <td>{delMod.length}</td>
                                                                    <td>{pctMod}%</td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="col-lg-4">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <h5 className="card-title fw-bold mb-0">Estado de los casos</h5>
                                            <small className="text-body-secondary">Ejecución #{ejecucionActual?.num}</small>

                                            <div
                                                className="stt-donut mx-auto my-3"
                                                style={{
                                                    background: total ? `conic-gradient(${segmentosDona})` : "var(--bs-secondary-bg)",
                                                }}
                                            >
                                                <div className="stt-donut-center">
                                                    <strong className="fs-4 lh-1">{total}</strong>
                                                    <small className="text-body-secondary">casos</small>
                                                </div>
                                            </div>

                                            <ul className="list-unstyled mb-0">
                                                {ESTADOS.map((est) => {
                                                    const cantidad = casosActuales.filter((c) => c.estado === est).length;
                                                    const pctEst = total ? Math.round((cantidad / total) * 100) : 0;
                                                    return (
                                                        <li key={est} className="d-flex justify-content-between align-items-center py-1 small">
                                                            <span className="d-flex align-items-center gap-2">
                                                                <span
                                                                    className="rounded-circle d-inline-block"
                                                                    style={{ width: 9, height: 9, background: COL[est] }}
                                                                ></span>
                                                                {est} ({pctEst}%)
                                                            </span>
                                                            <strong>{cantidad}</strong>
                                                        </li>
                                                    );
                                                })}
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="row g-3">
                                <div className="col-lg-6">
                                    <div className="card shadow-sm">
                                        <div className="card-body">
                                            <h5 className="card-title fw-bold mb-1">Métricas por severidad</h5>
                                            <p className="text-body-secondary small mb-3">Dónde están los pendientes</p>
                                            <div className="table-responsive">
                                                <table className="table align-middle mb-0">
                                                    <thead>
                                                        <tr>
                                                            <th>Severidad</th>
                                                            <th>Total</th>
                                                            <th>Pend.</th>
                                                            <th>Incid.</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {SEVS.map((sev) => {
                                                            const delSev = casosActuales.filter((c) => c.severidad === sev);
                                                            const pendSev = delSev.filter((c) => c.estado === "Pendiente").length;
                                                            const incidSev = delSev.filter(
                                                                (c) => c.estado === "Fallido" || c.estado === "Bloqueado"
                                                            ).length;
                                                            return (
                                                                <tr key={sev}>
                                                                    <td className="fw-bold small">{sev}</td>
                                                                    <td>{delSev.length}</td>
                                                                    <td>{pendSev}</td>
                                                                    <td>{incidSev}</td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* VISTA 2: MI AVANCE */}
                    {datos.vista === "mio" && (
                        <div className="d-grid gap-3">
                            <div className="card shadow-sm">
                                <div className="card-body">
                                    <div className="d-flex justify-content-between align-items-center mb-2">
                                        <div>
                                            <h5 className="fw-bold mb-0">
                                                {misCasosAsignados.length
                                                    ? `Revisaste ${misCasosRevisados.length} de ${misCasosAsignados.length} ${misCasosAsignados.length === 1 ? "caso asignado" : "casos asignados"}`
                                                    : "Aún no tienes casos asignados en esta ejecución"}
                                            </h5>
                                            <small className="text-body-secondary">
                                                {misCasosPendientes.length
                                                    ? `Te faltan ${misCasosPendientes.length} por revisar.`
                                                    : "Terminaste todos tus casos."}
                                            </small>
                                        </div>
                                        <span className="fs-2 fw-bold text-primary">{pctMiAvance}%</span>
                                    </div>

                                    <div className="progress mb-3" style={{ height: 12 }}>
                                        <div className="progress-bar bg-success" style={{ width: `${pctMiAvance}%` }}></div>
                                    </div>

                                    <div className="d-flex flex-wrap gap-3 small">
                                        {ESTADOS.map((est) => {
                                            const cantEst = misCasosAsignados.filter((c) => c.estado === est).length;
                                            return (
                                                <span key={est} className="d-flex align-items-center gap-1">
                                                    <span
                                                        className="rounded-circle d-inline-block"
                                                        style={{ width: 9, height: 9, background: COL[est] }}
                                                    ></span>
                                                    <strong>{cantEst}</strong>
                                                    <span className="text-body-secondary">{est}</span>
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            <div className="row g-3">
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Casos asignados</small>
                                            <h2 className="fw-bold mb-0">{misCasosAsignados.length}</h2>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Casos revisados</small>
                                            <h2 className="fw-bold mb-0">{misCasosRevisados.length}</h2>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Aprobados</small>
                                            <h2 className="fw-bold mb-0">
                                                {misAprobados} <span className="fs-5 text-body-secondary">({pctMisAprobados}%)</span>
                                            </h2>
                                        </div>
                                    </div>
                                </div>
                                <div className="col-sm-6 col-xl-3">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <small className="text-body-secondary">Con incidencias</small>
                                            <h2 className="fw-bold mb-0">{misIncidencias}</h2>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="row g-3">
                                <div className="col-lg-6">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <h5 className="card-title fw-bold mb-1">Mis casos por revisar</h5>
                                            <p className="text-body-secondary small mb-3">
                                                Casos asignados a ti en estado Pendiente (clic para ejecutar)
                                            </p>
                                            {misCasosPendientes.length ? (
                                                <div className="table-responsive">
                                                    <table className="table table-hover align-middle mb-0">
                                                        <thead>
                                                            <tr>
                                                                <th>ID</th>
                                                                <th>Módulo</th>
                                                                <th>Escenario</th>
                                                                <th>Severidad</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {misCasosPendientes.map((c) => (
                                                                <tr key={c.casoId} style={{ cursor: "pointer" }} onClick={() => abrirModalEjecucion(c)}>
                                                                    <td>
                                                                        <code>{c.casoId}</code>
                                                                    </td>
                                                                    <td>{c.modulo}</td>
                                                                    <td>{c.escenario}</td>
                                                                    <td className="fw-bold small">{c.severidad}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                <p className="text-body-secondary text-center py-4 mb-0">
                                                    No tienes casos pendientes por revisar.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="col-lg-6">
                                    <div className="card shadow-sm h-100">
                                        <div className="card-body">
                                            <h5 className="card-title fw-bold mb-1">Disponibles sin asignar</h5>
                                            <p className="text-body-secondary small mb-3">
                                                {casosSinAsignar.length} casos libres en esta ejecución
                                            </p>
                                            {casosSinAsignar.length ? (
                                                <div className="table-responsive">
                                                    <table className="table table-hover align-middle mb-0">
                                                        <thead>
                                                            <tr>
                                                                <th>ID</th>
                                                                <th>Módulo</th>
                                                                <th>Escenario</th>
                                                                <th>Severidad</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {casosSinAsignar.map((c) => (
                                                                <tr key={c.casoId} style={{ cursor: "pointer" }} onClick={() => abrirModalEjecucion(c)}>
                                                                    <td>
                                                                        <code>{c.casoId}</code>
                                                                    </td>
                                                                    <td>{c.modulo}</td>
                                                                    <td>{c.escenario}</td>
                                                                    <td className="fw-bold small">{c.severidad}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                <p className="text-body-secondary text-center py-4 mb-0">No quedan casos sin asignar.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="card shadow-sm">
                                <div className="card-body">
                                    <h5 className="card-title fw-bold mb-1">Mi actividad reciente</h5>
                                    <p className="text-body-secondary small mb-3">
                                        Auditoría de tus acciones en esta ejecución ({usuarioActual.nombre})
                                    </p>
                                    {miActividadReciente.length ? (
                                        <div className="table-responsive">
                                            <table className="table align-middle mb-0">
                                                <thead>
                                                    <tr>
                                                        <th>Fecha y hora</th>
                                                        <th>ID Caso</th>
                                                        <th>Cambio</th>
                                                        <th>Comentarios</th>
                                                        <th>Ticket</th>
                                                        <th>Evidencia</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {miActividadReciente.map((r) => (
                                                        <tr key={r.id}>
                                                            <td className="small">{r.fecha}</td>
                                                            <td>
                                                                <code>{r.casoId}</code>
                                                            </td>
                                                            <td>
                                                                {r.de && <span className={`badge ${badgeEstado(r.de)} me-1`}>{r.de}</span>}
                                                                → <span className={`badge ${badgeEstado(r.estado)} ms-1`}>{r.estado}</span>
                                                            </td>
                                                            <td className="small">{r.comentarios || "—"}</td>
                                                            <td>
                                                                <code>{r.ticket || "—"}</code>
                                                            </td>
                                                            <td className="small">{renderEvidenciaLink(r.evidencia, r.evidenciaUrl)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <p className="text-body-secondary text-center py-3 mb-0">
                                            Aún no registras eventos de auditoría en esta ejecución.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* VISTA 3: GRILLA DE EJECUCIÓN */}
                    {datos.vista === "grilla" && (
                        <div className="d-grid gap-3">
                            <div className="card shadow-sm">
                                <div className="card-body">
                                    <div className="row g-2">
                                        <div className="col-md-3">
                                            <input
                                                className="form-control"
                                                placeholder="Buscar por ID, módulo o escenario..."
                                                value={busqueda}
                                                onChange={(e) => setBusqueda(e.target.value)}
                                            />
                                        </div>
                                        <div className="col-md-2">
                                            <SelectSimple
                                                valor={filtroMod}
                                                alCambiar={setFiltroMod}
                                                placeholder="Todos los módulos"
                                                opciones={modulosUnicos.map((m) => ({ value: m, label: m }))}
                                            />
                                        </div>
                                        <div className="col-md-1">
                                            <SelectSimple
                                                valor={filtroSev}
                                                alCambiar={setFiltroSev}
                                                placeholder="Severidad"
                                                opciones={SEVS.map((s) => ({ value: s, label: s }))}
                                            />
                                        </div>
                                        <div className="col-md-2">
                                            <SelectSimple
                                                valor={filtroEst}
                                                alCambiar={setFiltroEst}
                                                placeholder="Todo estado"
                                                opciones={ESTADOS.map((es) => ({ value: es, label: es }))}
                                            />
                                        </div>
                                        <div className="col-md-2">
                                            <SelectSimple
                                                valor={filtroTester}
                                                alCambiar={setFiltroTester}
                                                placeholder="Todos los testers"
                                                opciones={[
                                                    { value: "__SIN_ASIGNAR__", label: "Sin asignar" },
                                                    ...testersDisponibles.map((t) => ({ value: t, label: t })),
                                                ]}
                                            />
                                        </div>
                                        <div className="col-md-2 d-flex gap-1">
                                            <input
                                                type="date"
                                                className="form-control"
                                                value={filtroFecha}
                                                onChange={(e) => setFiltroFecha(e.target.value)}
                                                title="Filtrar por fecha de ejecución"
                                            />
                                            <button
                                                type="button"
                                                className="btn btn-outline-secondary"
                                                onClick={() => {
                                                    setBusqueda("");
                                                    setFiltroMod("");
                                                    setFiltroSev("");
                                                    setFiltroEst("");
                                                    setFiltroTester("");
                                                    setFiltroFecha("");
                                                }}
                                                title="Limpiar filtros"
                                            >
                                                Limpiar
                                            </button>
                                        </div>
                                    </div>

                                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2 border-top">
                                        <small className="text-body-secondary">
                                            {casosFiltrados.length} de {casosActuales.length} casos · las exportaciones respetan estos filtros
                                        </small>
                                        {esLider && (
                                            <div className="d-flex gap-2">
                                                <button
                                                    type="button"
                                                    className="btn btn-outline-secondary btn-sm"
                                                    onClick={exportarCSV}
                                                >
                                                    <i className="bi bi-download me-1"></i>CSV
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-outline-secondary btn-sm"
                                                    onClick={exportarPDF}
                                                >
                                                    <i className="bi bi-file-earmark-pdf me-1"></i>PDF
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="card shadow-sm">
                                <div className="table-responsive">
                                    <table className="table table-hover align-middle mb-0">
                                        <thead>
                                            <tr>
                                                <th>Estado</th>
                                                <th>ID</th>
                                                <th>Módulo</th>
                                                <th>Escenario</th>
                                                <th>Severidad</th>
                                                <th>Tester</th>
                                                <th>Fecha ejec.</th>
                                                <th>Acciones</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {casosFiltrados.map((c) => (
                                                <tr key={c.casoId} style={{ cursor: "pointer" }} onClick={() => abrirModalEjecucion(c)}>
                                                    <td>
                                                        <span className={`badge ${badgeEstado(c.estado)}`}>{c.estado}</span>
                                                    </td>
                                                    <td className="text-nowrap">
                                                        <code>{c.casoId}</code>
                                                    </td>
                                                    <td>{c.modulo}</td>
                                                    <td>{c.escenario}</td>
                                                    <td className="fw-bold small">{c.severidad}</td>
                                                    <td className="text-nowrap">
                                                        {c.tester || <span className="text-body-secondary">Sin asignar</span>}
                                                    </td>
                                                    <td className="small text-nowrap">{c.fecha || "—"}</td>
                                                    <td className="text-nowrap" onClick={(e) => e.stopPropagation()}>
                                                        <div className="d-flex gap-1">
                                                            <button
                                                                type="button"
                                                                className="btn btn-outline-secondary btn-sm"
                                                                title="Ver historial entre ciclos"
                                                                onClick={() => setCasoHistorial(c)}
                                                            >
                                                                <i className="bi bi-clock-history"></i>
                                                            </button>
                                                            {esLider && (
                                                                <button
                                                                    type="button"
                                                                    className="btn btn-outline-danger btn-sm"
                                                                    disabled={bloqueada}
                                                                    onClick={() => eliminarCaso(c)}
                                                                >
                                                                    Eliminar
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* VISTA 4: HISTORIAL DE AUDITORÍA */}
                    {datos.vista === "hist" && (
                        <div className="card shadow-sm">
                            <div className="table-responsive">
                                <table className="table align-middle mb-0">
                                    <thead className="text-nowrap">
                                        <tr>
                                            <th>Fecha y hora</th>
                                            <th>Usuario</th>
                                            <th>ID Caso</th>
                                            <th>Cambio</th>
                                            <th>Comentarios</th>
                                            <th>Ticket</th>
                                            <th>Evidencia</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {logsEjecucion.map((r) => (
                                            <tr key={r.id}>
                                                <td className="small text-nowrap">{r.fecha}</td>
                                                <td className="fw-semibold text-nowrap">
                                                    {r.actor || r.tester || "Sistema"}
                                                </td>
                                                <td className="text-nowrap">
                                                    <code>{r.casoId}</code>
                                                </td>
                                                <td className="text-nowrap">
                                                    {r.de && <span className={`badge ${badgeEstado(r.de)} me-1`}>{r.de}</span>}
                                                    → <span className={`badge ${badgeEstado(r.estado)} ms-1`}>{r.estado}</span>
                                                </td>
                                                <td className="small" style={{ minWidth: "180px" }}>
                                                    {r.comentarios || "—"}
                                                </td>
                                                <td className="text-nowrap">
                                                    <code>{r.ticket || "—"}</code>
                                                </td>
                                                <td className="small text-nowrap">{renderEvidenciaLink(r.evidencia, r.evidenciaUrl)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* VISTA 5: GESTIÓN DE USUARIOS */}
                    {datos.vista === "usuarios" && esLider && (
                        <div className="d-grid gap-3">
                            <div className="card shadow-sm">
                                <div className="card-body">
                                    <h5 className="card-title fw-bold">Crear nueva cuenta</h5>
                                    <form className="row g-2 mt-1" onSubmit={agregarUsuario}>
                                        <div className="col-md-3">
                                            <input
                                                className="form-control"
                                                placeholder="Nombre completo"
                                                value={nuevoUsuario.nombre}
                                                onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, nombre: e.target.value })}
                                            />
                                        </div>
                                        <div className="col-md-3">
                                            <input
                                                type="email"
                                                className="form-control"
                                                placeholder="Email"
                                                value={nuevoUsuario.email}
                                                onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, email: e.target.value })}
                                            />
                                        </div>
                                        <div className="col-md-2">
                                            <select
                                                className="form-select"
                                                value={nuevoUsuario.rol}
                                                onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, rol: e.target.value })}
                                            >
                                                <option>Tester</option>
                                                <option>Líder</option>
                                                <option>Jefatura</option>
                                            </select>
                                        </div>
                                        <div className="col-md-2">
                                            <input
                                                type="password"
                                                className="form-control"
                                                placeholder="Contraseña"
                                                value={nuevoUsuario.pass}
                                                onChange={(e) => setNuevoUsuario({ ...nuevoUsuario, pass: e.target.value })}
                                            />
                                        </div>
                                        <div className="col-md-2">
                                            <button type="submit" className="btn btn-primary w-100">
                                                Crear
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            </div>

                            <div className="card shadow-sm">
                                <div className="table-responsive">
                                    <table className="table align-middle mb-0">
                                        <thead>
                                            <tr>
                                                <th>Nombre</th>
                                                <th>Rol</th>
                                                <th>Email</th>
                                                <th>Acción</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {datos.usuarios.map((u) => (
                                                <tr key={u.id}>
                                                    <td>{u.nombre}</td>
                                                    <td>
                                                        <span className="badge text-bg-secondary">{u.rol}</span>
                                                    </td>
                                                    <td>{u.email}</td>
                                                    <td>
                                                        {u.id === usuarioActual.id ? (
                                                            <span className="text-body-secondary small">(Sesión actual)</span>
                                                        ) : (
                                                            <button
                                                                className="btn btn-outline-danger btn-sm"
                                                                onClick={() => borrarUsuario(u)}
                                                            >
                                                                Eliminar
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* MODAL: NUEVO AMBIENTE */}
            {modalAmb && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.5)" }}>
                    <div className="modal-dialog modal-dialog-centered px-3">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">Nuevo ambiente</h5>
                                <button className="btn-close" onClick={() => setModalAmb(false)}></button>
                            </div>
                            <div className="modal-body">
                                <label className="form-label">Nombre (ej. QA, STAGING, PROD)</label>
                                <input
                                    className="form-control mb-3"
                                    value={nombreNuevoAmb}
                                    onChange={(e) => setNombreNuevoAmb(e.target.value)}
                                />
                                <p className="small text-body-secondary mb-0">
                                    Se creará la <strong>Ejecución #1</strong>. ¿Deseas importar el catálogo maestro?
                                </p>
                            </div>
                            <div className="modal-footer">
                                <button className="btn btn-secondary" onClick={() => setModalAmb(false)}>
                                    Cancelar
                                </button>
                                <button className="btn btn-outline-primary" onClick={() => crearAmbiente(false)}>
                                    No, vacío
                                </button>
                                <button className="btn btn-primary" onClick={() => crearAmbiente(true)}>
                                    Sí, importar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: NUEVA EJECUCIÓN */}
            {modalNuevaEj && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.5)" }}>
                    <div className="modal-dialog modal-dialog-centered px-3">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">Nueva ejecución</h5>
                                <button className="btn-close" onClick={() => setModalNuevaEj(false)}></button>
                            </div>
                            <div className="modal-body">
                                <p className="small text-body-secondary">
                                    {ejecucionEnCurso
                                        ? `La Ejecución #${ejecucionEnCurso.num} (en curso) se finalizará automáticamente.`
                                        : "Se creará la siguiente ejecución del ambiente."}
                                </p>

                                <div className="form-check border rounded p-3 mb-2">
                                    <input
                                        className="form-check-input ms-0 me-2"
                                        type="radio"
                                        name="opcionEj"
                                        id="optCatalogo"
                                        checked={opcionNuevaEj === "catalogo"}
                                        onChange={() => setOpcionNuevaEj("catalogo")}
                                    />
                                    <label className="form-check-label" htmlFor="optCatalogo">
                                        Importar el catálogo maestro (todo en Pendiente)
                                    </label>
                                </div>

                                <div className="form-check border rounded p-3 mb-2">
                                    <input
                                        className="form-check-input ms-0 me-2"
                                        type="radio"
                                        name="opcionEj"
                                        id="optAnterior"
                                        checked={opcionNuevaEj === "anterior"}
                                        onChange={() => setOpcionNuevaEj("anterior")}
                                    />
                                    <label className="form-check-label" htmlFor="optAnterior">
                                        Copiar los casos de la ejecución anterior (todo en Pendiente)
                                    </label>
                                </div>

                                <div className="form-check border rounded p-3">
                                    <input
                                        className="form-check-input ms-0 me-2"
                                        type="radio"
                                        name="opcionEj"
                                        id="optVacia"
                                        checked={opcionNuevaEj === "vacia"}
                                        onChange={() => setOpcionNuevaEj("vacia")}
                                    />
                                    <label className="form-check-label" htmlFor="optVacia">
                                        Ejecución vacía (crear casos desde cero)
                                    </label>
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button className="btn btn-secondary" onClick={() => setModalNuevaEj(false)}>
                                    Cancelar
                                </button>
                                <button className="btn btn-primary" onClick={confirmarNuevaEjecucion}>
                                    Crear ejecución
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: FINALIZAR EJECUCIÓN */}
            {modalFinEj && ejecucionActual && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.55)" }}>
                    <div className="modal-dialog modal-dialog-centered px-3">
                        <div className="modal-content shadow-lg">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold d-flex align-items-center gap-2">
                                    <i className="bi bi-lock-fill text-warning"></i>
                                    Finalizar ejecución #{ejecucionActual.num}
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setModalFinEj(false)}
                                ></button>
                            </div>
                            <div className="modal-body">
                                <p className="mb-2">
                                    ¿Seguro que deseas finalizar la <strong>Ejecución #{ejecucionActual.num}</strong> del ambiente{" "}
                                    <strong>{ambienteActual}</strong>?
                                </p>
                                <p className="small text-body-secondary mb-0">
                                    Pasará a modo <strong>solo lectura</strong> y ya no se podrán editar ni agregar casos en este ciclo.
                                </p>
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setModalFinEj(false)}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-success"
                                    onClick={finalizarEjecucionActual}
                                >
                                    Sí, finalizar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: CONFIRMACIÓN DE ELIMINACIÓN */}
            {confirmacion && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.55)", zIndex: 1070 }}>
                    <div className="modal-dialog modal-dialog-centered px-3">
                        <div className="modal-content shadow-lg">
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold d-flex align-items-center gap-2">
                                    <i className="bi bi-exclamation-triangle-fill text-danger"></i>
                                    {confirmacion.titulo}
                                </h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setConfirmacion(null)}
                                ></button>
                            </div>
                            <div className="modal-body">
                                <p className="mb-0">{confirmacion.mensaje}</p>
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setConfirmacion(null)}
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-danger"
                                    onClick={() => {
                                        confirmacion.alConfirmar();
                                        setConfirmacion(null);
                                    }}
                                >
                                    Sí, eliminar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: HISTORIAL DEL CASO ENTRE CICLOS (HU09 / RF13) */}
            {casoHistorial && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.55)", zIndex: 1065 }}>
                    <div className="modal-dialog modal-lg modal-dialog-centered px-3">
                        <div className="modal-content shadow-lg">
                            <div className="modal-header">
                                <div>
                                    <h5 className="modal-title fw-bold">
                                        Historial de <code>{casoHistorial.casoId}</code>
                                    </h5>
                                    <small className="text-body-secondary">
                                        {casoHistorial.modulo} · {casoHistorial.escenario}
                                    </small>
                                </div>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setCasoHistorial(null)}
                                ></button>
                            </div>
                            <div className="modal-body">
                                {evolucionCaso.length ? (
                                    <div className="table-responsive">
                                        <table className="table align-middle mb-0">
                                            <thead className="text-nowrap">
                                                <tr>
                                                    <th>Ambiente / Ciclo</th>
                                                    <th>Fecha</th>
                                                    <th>Estado</th>
                                                    <th>Tester</th>
                                                    <th>Evidencia</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {evolucionCaso.map((reg) => (
                                                    <tr key={`${reg.ejId}-${casoHistorial.casoId}`}>
                                                        <td className="text-nowrap">
                                                            <strong>{reg.ambNombre}</strong> · Ej. #{reg.ejNum}
                                                        </td>
                                                        <td className="small text-nowrap">{reg.fecha}</td>
                                                        <td className="text-nowrap">
                                                            <span className={`badge ${badgeEstado(reg.estado)}`}>{reg.estado}</span>
                                                            {reg.corregido && (
                                                                <span className="badge text-bg-success ms-1" title="Pasó de Fallido a OK respecto al ciclo anterior">
                                                                    Corregido
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="text-nowrap">{reg.tester}</td>
                                                        <td className="small text-nowrap">{renderEvidenciaLink(reg.evidencia, reg.evidenciaUrl)}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : (
                                    <p className="text-body-secondary text-center py-3 mb-0">
                                        No hay registros históricos para este caso.
                                    </p>
                                )}
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setCasoHistorial(null)}
                                >
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: NUEVO CASO */}
            {modalCaso && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.5)" }}>
                    <div className="modal-dialog modal-dialog-centered px-3">
                        <form className="modal-content" onSubmit={guardarNuevoCaso}>
                            <div className="modal-header">
                                <h5 className="modal-title fw-bold">Nuevo caso de prueba</h5>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => {
                                        setModulosAbiertos(false);
                                        setModalCaso(false);
                                    }}
                                ></button>
                            </div>
                            <div className="modal-body">
                                <div className="mb-2">
                                    <label className="form-label">ID (solo números)</label>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        className="form-control"
                                        placeholder="Ej: 1001"
                                        value={nuevoCaso.id}
                                        onChange={(e) => {
                                            const soloNumeros = e.target.value.replace(/\D/g, "");
                                            setNuevoCaso({ ...nuevoCaso, id: soloNumeros });
                                        }}
                                    />
                                </div>
                                <div className="mb-2 position-relative">
                                    <label className="form-label">Módulo</label>
                                    <input
                                        className="form-control"
                                        autoComplete="off"
                                        placeholder="Selecciona uno existente o escribe uno nuevo"
                                        value={nuevoCaso.modulo}
                                        onFocus={() => setModulosAbiertos(true)}
                                        onBlur={() => setTimeout(() => setModulosAbiertos(false), 150)}
                                        onChange={(e) => {
                                            setNuevoCaso({ ...nuevoCaso, modulo: e.target.value });
                                            setModulosAbiertos(true);
                                        }}
                                    />
                                    {modulosAbiertos && (
                                        <div
                                            className="dropdown-menu show w-100 shadow mt-1 py-1"
                                            style={{
                                                maxHeight: "185px",
                                                overflowY: "auto",
                                                backgroundColor: "var(--bs-tertiary-bg)",
                                                borderColor: "var(--bs-border-color)",
                                            }}
                                        >
                                            {[...new Set([...datos.catalogo.map((c) => c.modulo), ...modulosUnicos])]
                                                .filter((m) => m.toLowerCase().includes(nuevoCaso.modulo.trim().toLowerCase()))
                                                .map((m) => (
                                                    <div
                                                        key={m}
                                                        className="dropdown-item d-flex align-items-center justify-content-between py-2 px-3"
                                                        style={{ cursor: "pointer" }}
                                                        onMouseDown={() => {
                                                            setNuevoCaso({ ...nuevoCaso, modulo: m });
                                                            setModulosAbiertos(false);
                                                        }}
                                                    >
                                                        <span>{m}</span>
                                                    </div>
                                                ))}
                                        </div>
                                    )}
                                </div>
                                <div className="mb-2">
                                    <label className="form-label">Escenario</label>
                                    <input
                                        className="form-control"
                                        value={nuevoCaso.escenario}
                                        onChange={(e) => setNuevoCaso({ ...nuevoCaso, escenario: e.target.value })}
                                    />
                                </div>
                                <div className="mb-2">
                                    <label className="form-label">Severidad</label>
                                    <select
                                        className="form-select"
                                        value={nuevoCaso.severidad}
                                        onChange={(e) => setNuevoCaso({ ...nuevoCaso, severidad: e.target.value })}
                                    >
                                        {SEVS.map((s) => (
                                            <option key={s} value={s}>
                                                {s}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="form-check mt-3">
                                    <input
                                        className="form-check-input"
                                        type="checkbox"
                                        id="chkCatalogoMaestro"
                                        checked={nuevoCaso.enCatalogo}
                                        onChange={(e) => setNuevoCaso({ ...nuevoCaso, enCatalogo: e.target.checked })}
                                    />
                                    <label className="form-check-label small" htmlFor="chkCatalogoMaestro">
                                        Agregar también al catálogo maestro (disponible para futuras ejecuciones y ambientes)
                                    </label>
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                        setModulosAbiertos(false);
                                        setModalCaso(false);
                                    }}
                                >
                                    Cancelar
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Crear caso
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: EJECUTAR CASO */}
            {casoEditando && (
                <div className="modal d-block" style={{ background: "rgba(0,0,0,0.5)" }}>
                    <div className="modal-dialog modal-dialog-centered px-3">
                        <form className="modal-content" onSubmit={guardarResultadoCaso}>
                            <div className="modal-header">
                                <div>
                                    <h5 className="modal-title fw-bold">
                                        {casoEditando.casoId} · {casoEditando.modulo}
                                    </h5>
                                    <small className="text-body-secondary">{casoEditando.escenario}</small>
                                </div>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => {
                                        setCasoEditando(null);
                                        setArchivoEvidencia(null);
                                    }}
                                ></button>
                            </div>
                            <div className="modal-body">
                                <div className="mb-3">
                                    <label className="form-label">Tester asignado</label>
                                    <select
                                        className="form-select"
                                        disabled={bloqueada}
                                        value={formEjecucion.tester}
                                        onChange={(e) => setFormEjecucion({ ...formEjecucion, tester: e.target.value })}
                                    >
                                        <option value="">Sin asignar</option>
                                        {datos.usuarios
                                            .filter((u) => u.rol !== "Jefatura")
                                            .map((u) => (
                                                <option key={u.id} value={u.nombre}>
                                                    {u.nombre}
                                                </option>
                                            ))}
                                    </select>
                                </div>

                                <div className="mb-3">
                                    <label className="form-label">Estado de ejecución</label>
                                    <select
                                        className="form-select"
                                        disabled={bloqueada}
                                        value={formEjecucion.estado}
                                        onChange={(e) => {
                                            setErrorEvidencia("");
                                            setFormEjecucion({ ...formEjecucion, estado: e.target.value });
                                        }}
                                    >
                                        {ESTADOS.map((es) => (
                                            <option key={es} value={es}>
                                                {es}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="mb-3">
                                    <label className="form-label">Comentarios</label>
                                    <textarea
                                        className="form-control"
                                        rows="2"
                                        disabled={bloqueada}
                                        value={formEjecucion.comentarios}
                                        onChange={(e) => setFormEjecucion({ ...formEjecucion, comentarios: e.target.value })}
                                    />
                                </div>

                                <div className="mb-3">
                                    <label className="form-label">Ticket Jira (opcional)</label>
                                    <input
                                        className="form-control"
                                        placeholder="BUG-1234"
                                        disabled={bloqueada}
                                        value={formEjecucion.ticket}
                                        onChange={(e) => setFormEjecucion({ ...formEjecucion, ticket: e.target.value })}
                                    />
                                </div>

                                <div className="mb-2">
                                    <label className="form-label d-flex justify-content-between">
                                        <span>Evidencia (PNG, JPG o PDF · máx. 5 MB)</span>
                                        <small className={formEjecucion.estado === "Fallido" ? "text-danger fw-semibold" : "text-body-secondary"}>
                                            {formEjecucion.estado === "Fallido" ? "Obligatoria" : "Opcional"}
                                        </small>
                                    </label>

                                    <input
                                        type="file"
                                        className={`form-control ${errorEvidencia ? "is-invalid" : ""}`}
                                        accept=".png,.jpg,.jpeg,.pdf"
                                        disabled={bloqueada}
                                        onChange={(e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            const ext = file.name.split(".").pop()?.toLowerCase();
                                            if (!["png", "jpg", "jpeg", "pdf"].includes(ext)) {
                                                setErrorEvidencia("Formato no permitido. Usa PNG, JPG o PDF.");
                                                e.target.value = "";
                                                return;
                                            }
                                            if (file.size > 5 * 1024 * 1024) {
                                                setErrorEvidencia("El archivo supera el límite de 5 MB.");
                                                e.target.value = "";
                                                return;
                                            }
                                            setArchivoEvidencia(file);
                                            setFormEjecucion((prev) => ({ ...prev, evidencia: file.name }));
                                            setErrorEvidencia("");
                                        }}
                                    />

                                    {errorEvidencia && (
                                        <div className="invalid-feedback d-block">{errorEvidencia}</div>
                                    )}

                                    {formEjecucion.evidencia && (
                                        <div className="d-flex align-items-center justify-content-between mt-2 px-2 py-1 rounded border bg-body-tertiary small">
                                            {formEjecucion.evidenciaUrl ? (
                                                <button
                                                    type="button"
                                                    className="btn btn-link btn-sm p-0 text-truncate text-decoration-none text-start"
                                                    onClick={() =>
                                                        setEvidenciaPreview({
                                                            url: formEjecucion.evidenciaUrl,
                                                            nombre: formEjecucion.evidencia,
                                                        })
                                                    }
                                                >
                                                    <i className="bi bi-paperclip me-1"></i>
                                                    {formEjecucion.evidencia}
                                                </button>
                                            ) : (
                                                <span className="text-truncate">
                                                    <i className="bi bi-paperclip me-1"></i>
                                                    {formEjecucion.evidencia}
                                                </span>
                                            )}
                                            {!bloqueada && (
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-link text-danger p-0 ms-2 text-decoration-none"
                                                    onClick={() => {
                                                        setArchivoEvidencia(null);
                                                        setFormEjecucion((prev) => ({
                                                            ...prev,
                                                            evidencia: "",
                                                            evidenciaUrl: "",
                                                        }));
                                                    }}
                                                >
                                                    Quitar
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary me-auto"
                                    onClick={() => setCasoHistorial(casoEditando)}
                                >
                                    <i className="bi bi-clock-history me-1"></i>Historial
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => {
                                        setCasoEditando(null);
                                        setArchivoEvidencia(null);
                                    }}
                                >
                                    Cerrar
                                </button>
                                {!bloqueada && (
                                    <button type="submit" className="btn btn-primary">
                                        Guardar cambios
                                    </button>
                                )}
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL: VISOR DE EVIDENCIA */}
            {evidenciaPreview && (
                <div
                    className="modal d-block"
                    style={{ background: "rgba(0,0,0,0.75)", zIndex: 1080 }}
                    onClick={() => setEvidenciaPreview(null)}
                >
                    <div
                        className="modal-dialog modal-lg modal-dialog-centered px-3"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="modal-content shadow-lg">
                            <div className="modal-header">
                                <h6 className="modal-title fw-bold text-truncate">
                                    <i className="bi bi-paperclip me-1"></i>
                                    {evidenciaPreview.nombre}
                                </h6>
                                <button
                                    type="button"
                                    className="btn-close"
                                    onClick={() => setEvidenciaPreview(null)}
                                ></button>
                            </div>
                            <div className="modal-body text-center p-3">
                                {evidenciaPreview.url.toLowerCase().endsWith(".pdf") ? (
                                    <iframe
                                        src={evidenciaPreview.url}
                                        title={evidenciaPreview.nombre}
                                        style={{ width: "100%", height: "70vh", border: "none" }}
                                    />
                                ) : (
                                    <img
                                        src={evidenciaPreview.url}
                                        alt={evidenciaPreview.nombre}
                                        className="img-fluid rounded"
                                        style={{ maxHeight: "70vh", objectFit: "contain" }}
                                    />
                                )}
                            </div>
                            <div className="modal-footer">
                                <a
                                    href={evidenciaPreview.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="btn btn-outline-secondary btn-sm me-auto"
                                >
                                    Abrir en pestaña nueva
                                </a>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    onClick={() => setEvidenciaPreview(null)}
                                >
                                    Cerrar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ALERTA FLOTANTE */}
            {alertaFlotante && (
                <div
                    className="position-fixed top-0 start-50 translate-middle-x mt-3 px-3"
                    style={{ zIndex: 2000, maxWidth: "460px", width: "100%" }}
                >
                    <div
                        className={`alert alert-${alertaFlotante.tipo} shadow-lg d-flex align-items-start gap-2 mb-0`}
                        role="alert"
                    >
                        <i
                            className={`bi ${alertaFlotante.tipo === "success"
                                ? "bi-check-circle-fill"
                                : alertaFlotante.tipo === "danger"
                                    ? "bi-x-octagon-fill"
                                    : "bi-exclamation-triangle-fill"
                                } fs-5 mt-1`}
                        ></i>
                        <div className="flex-grow-1">
                            <div className="fw-bold">{alertaFlotante.titulo}</div>
                            <div className="small">{alertaFlotante.mensaje}</div>
                        </div>
                        <button
                            type="button"
                            className="btn-close"
                            onClick={() => setAlertaFlotante(null)}
                        ></button>
                    </div>
                </div>
            )}
        </div>
    );
}