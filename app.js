// ===== Referencias =====
const pantallaLogin = document.getElementById('pantalla-login');
const app = document.getElementById('app');
const formLogin = document.getElementById('form-login');
const loginUsuario = document.getElementById('login-usuario');
const loginPassword = document.getElementById('login-password');
const loginMensaje = document.getElementById('login-mensaje');
const btnCerrarSesion = document.getElementById('btn-cerrar-sesion');
const btnCambiarPassword = document.getElementById('btn-cambiar-password');
const btnToggleTema = document.getElementById('btn-toggle-tema');
const badgeRol = document.getElementById('badge-rol');

const form = document.getElementById('form-visita');
const mensaje = document.getElementById('mensaje');
const estadoConexion = document.getElementById('estado-conexion');
const contadorPendientes = document.getElementById('contador-pendientes');
const btnLimpiar = document.getElementById('btn-limpiar');
const btnSincronizar = document.getElementById('btn-sincronizar');
const campoDni = document.getElementById('dni');
const campoApellido = document.getElementById('apellido');
const campoNombre = document.getElementById('nombre');
const campoGuardia = document.getElementById('guardia');

const spinnerGlobal = document.getElementById('spinner-global');
const spinnerTexto = document.getElementById('spinner-texto');
const badgePendientes = document.getElementById('badge-pendientes');
// Formatea una fecha ISO a string legible en hora argentina, formato 24hs
function formatearFecha(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
      timeZone: 'America/Argentina/Buenos_Aires'
    });
  } catch (e) {
    return String(iso);
  }
}
// Formatea la fecha de alta de guardias/usuarios.
// El server puede guardar "YYYY-MM-DD" (solo fecha) o ISO completo con hora.
function formatearFechaAlta(valor) {
  if (!valor) return '';
  try {
    const soloFecha = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (soloFecha) {
      return `${soloFecha[3]}/${soloFecha[2]}/${soloFecha[1]}`;
    }
    return new Date(valor).toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
      timeZone: 'America/Argentina/Buenos_Aires'
    });
  } catch (e) {
    return String(valor);
  }
}


// ===== Paleta OCASA para gráficos =====
const COLORES_OCASA = {
  acento: '#3CB9BF',
  acentoClaro: '#4DD0D6',
  exito: '#2E7D5E',
  advertencia: '#D68910',
  peligro: '#C0392B',
  morado: '#7C5CBF',
  azul: '#3B7DD8',
  gris: '#5E6E76'
};

const PALETA_GUARDIAS = ['#3CB9BF', '#2E7D5E', '#D68910', '#C0392B', '#7C5CBF', '#3B7DD8'];
const PALETA_MOTIVOS = ['#3CB9BF', '#2E7D5E', '#D68910', '#C0392B', '#7C5CBF'];

// ===== Funciones auxiliares =====
function mostrarSpinner(texto) {
  if (spinnerTexto) spinnerTexto.textContent = texto || 'Cargando...';
  if (spinnerGlobal) spinnerGlobal.style.display = 'flex';
}
function ocultarSpinner() {
  if (spinnerGlobal) spinnerGlobal.style.display = 'none';
}

let SESION = null;
let registrosVisibles = [];
let totalRegistros = 0;       // total del server (con filtros)
let offsetActual = 0;         // cuántos ya trajimos
const LIMITE_HISTORIAL = 50;  // registros por página
let chartDias = null, chartGuardias = null, chartMotivos = null;
let timerFiltro = null;
let fpDesde, fpHasta, fpStatsDesde, fpStatsHasta;

// ============================================================
// TEMA (MODO OSCURO)
// ============================================================
function aplicarTema(tema) {
  if (tema === 'dark') {
    document.body.classList.add('dark-mode');
    if (btnToggleTema) {
      btnToggleTema.textContent = '☀️';
      btnToggleTema.title = 'Cambiar a modo claro';
    }
    localStorage.setItem('tema', 'dark');
  } else {
    document.body.classList.remove('dark-mode');
    if (btnToggleTema) {
      btnToggleTema.textContent = '🌙';
      btnToggleTema.title = 'Cambiar a modo oscuro';
    }
    localStorage.setItem('tema', 'light');
  }
  if (chartDias || chartGuardias || chartMotivos) actualizarColoresGraficos();
}

function initTema() {
  const guardado = localStorage.getItem('tema');
  const prefiereOscuro = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const temaInicial = guardado || (prefiereOscuro ? 'dark' : 'light');
  aplicarTema(temaInicial);
}

if (btnToggleTema) {
  btnToggleTema.addEventListener('click', () => {
    const esOscuro = document.body.classList.contains('dark-mode');
    aplicarTema(esOscuro ? 'light' : 'dark');
  });
}

// ============================================================
// FLATPICKR (CALENDARIO)
// ============================================================
function initFlatpickr() {
  if (typeof flatpickr === 'undefined') {
    console.warn('Flatpickr no está cargado.');
    return;
  }
  if (typeof flatpickr.l10ns !== 'undefined' && flatpickr.l10ns.es) {
    flatpickr.localize(flatpickr.l10ns.es);
  }
  const opcionesBase = {
    dateFormat: 'Y-m-d',
    altInput: true,
    altFormat: 'd/m/Y',
    disableMobile: true,
    allowInput: false
  };

  const elDesde = document.getElementById('filtro-fecha-desde');
  const elHasta = document.getElementById('filtro-fecha-hasta');
  const elStatsDesde = document.getElementById('stats-desde');
  const elStatsHasta = document.getElementById('stats-hasta');

  if (elDesde) {
   if (elDesde) fpDesde = flatpickr(elDesde, { ...opcionesBase });
  if (elHasta) fpHasta = flatpickr(elHasta, { ...opcionesBase });
  }

  if (elStatsDesde) {
    fpStatsDesde = flatpickr(elStatsDesde, {
      ...opcionesBase,
      onChange: () => {
        if (timerFiltro) clearTimeout(timerFiltro);
        timerFiltro = setTimeout(actualizarEstadisticas, 300);
      }
    });
  }

  if (elStatsHasta) {
    fpStatsHasta = flatpickr(elStatsHasta, {
      ...opcionesBase,
      onChange: () => {
        if (timerFiltro) clearTimeout(timerFiltro);
        timerFiltro = setTimeout(actualizarEstadisticas, 300);
      }
    });
  }
}

function actualizarColoresGraficos() {
  const esOscuro = document.body.classList.contains('dark-mode');
  const colorTexto = esOscuro ? '#E8EEF0' : '#1A2B32';
  const colorGrilla = esOscuro ? '#2E454F' : '#DDE3E6';
  const colorAcento = esOscuro ? COLORES_OCASA.acentoClaro : COLORES_OCASA.acento;

  if (chartDias) {
    chartDias.data.datasets[0].borderColor = colorAcento;
    chartDias.data.datasets[0].backgroundColor = esOscuro ? 'rgba(77,208,214,0.15)' : 'rgba(60,185,191,0.15)';
    chartDias.options.scales.x.ticks.color = colorTexto;
    chartDias.options.scales.y.ticks.color = colorTexto;
    chartDias.options.scales.x.grid.color = colorGrilla;
    chartDias.options.scales.y.grid.color = colorGrilla;
    chartDias.update();
  }
  if (chartGuardias) {
    chartGuardias.options.plugins.legend.labels.color = colorTexto;
    chartGuardias.update();
  }
  if (chartMotivos) {
    chartMotivos.options.plugins.legend.labels.color = colorTexto;
    chartMotivos.update();
  }
}

// ============================================================
// SESIÓN
// ============================================================
function obtenerIdEquipo() {
  let id = localStorage.getItem('id_equipo');
  if (!id) {
    id = 'PC-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8);
    localStorage.setItem('id_equipo', id);
  }
  return id;
}
const ID_EQUIPO = obtenerIdEquipo();

async function sha256(texto) {
  const encoder = new TextEncoder();
  const data = encoder.encode(texto);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function guardarSesion(sesion) {
  SESION = sesion;
  localStorage.setItem('sesion', JSON.stringify(sesion));
  if (sesion.hash_password) localStorage.setItem('hash_password', sesion.hash_password);
}

function cargarSesion() {
  const raw = localStorage.getItem('sesion');
  if (!raw) return null;
  try {
    const sesion = JSON.parse(raw);
    if (sesion.fecha_expiracion && new Date(sesion.fecha_expiracion) < new Date()) {
      localStorage.removeItem('sesion');
      return null;
    }
    return sesion;
  } catch (e) {
    localStorage.removeItem('sesion');
    return null;
  }
}

function borrarSesion() {
  SESION = null;
  localStorage.removeItem('sesion');
  localStorage.removeItem('hash_password');
}

function mostrarLogin() {
  pantallaLogin.style.display = 'flex';
  app.classList.add('app-oculta');
  loginUsuario.focus();
}

function mostrarApp() {
  pantallaLogin.style.display = 'none';
  app.classList.remove('app-oculta');
  campoGuardia.value = SESION.guardia || '';

  if (SESION.rol === 'master') {
    badgeRol.textContent = 'Master';
    badgeRol.className = 'badge-rol master';
  } else if (SESION.rol === 'admin') {
    badgeRol.textContent = 'Admin';
    badgeRol.className = 'badge-rol';
  } else {
    badgeRol.textContent = 'Guardia';
    badgeRol.className = 'badge-rol guardia';
  }

  configurarPestanaAdmin();
  configurarBotonExportar();
    // Mostrar subpestaña "Sistema" solo para master
  const subpestanaSistema = document.getElementById('subpestana-sistema');
  if (subpestanaSistema) {
    subpestanaSistema.style.display = (SESION.rol === 'master') ? 'inline-block' : 'none';
  }
    // Mostrar botón "Cerrar sesiones" solo para master
  const btnCerrarSesiones = document.getElementById('btn-cerrar-sesiones');
  if (btnCerrarSesiones) {
    btnCerrarSesiones.style.display = (SESION.rol === 'master') ? 'inline-block' : 'none';
  }
    // Mostrar botón "Pendientes de sync" solo para master
  const btnPendientesSync = document.getElementById('btn-pendientes-sync');
  if (btnPendientesSync) {
    btnPendientesSync.style.display = (SESION.rol === 'master') ? 'inline-block' : 'none';
  }
  campoDni.focus();

  // Iniciar actualización automática de pendientes
  iniciarAutoActualizacion();
}

function configurarBotonExportar() {
  const btn = document.getElementById('btn-exportar-csv');
  if (!btn) return;
  const esAdminOMaster = SESION && (SESION.rol === 'admin' || SESION.rol === 'master');
  btn.style.display = esAdminOMaster ? 'inline-block' : 'none';
}

// ============================================================
// USUARIOS (sincronización)
// ============================================================
async function sincronizarUsuarios() {
  if (!navigator.onLine) return;
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerUsuarios' })
    });
    const d = await r.json();
    if (d.ok && d.usuarios) await guardarUsuarios(d.usuarios);
  } catch (e) {
    console.warn(e);
  }
}

// ============================================================
// LOGIN
// ============================================================
async function loginOnline(usuario, password) {
  const r = await fetch(CONFIG.URL_SERVIDOR, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'login', usuario, password })
  });
  return await r.json();
}

async function loginOffline(usuario, password) {
  const u = await obtenerUsuarioLocal(usuario);
  if (!u) return { ok: false, error: 'Usuario no encontrado (sin conexión)' };
  if (u.estado !== 'activo') return { ok: false, error: 'Usuario inactivo' };
  const hash = await sha256(password);
  if (hash !== u.hash_password) return { ok: false, error: 'Contraseña incorrecta' };
  const exp = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return {
    ok: true,
    token_sesion: 'LOCAL-' + Date.now(),
    usuario: u.usuario,
    rol: u.rol,
    guardia: u.id_guardia,
    fecha_expiracion: exp.toISOString(),
    hash_password: u.hash_password,
    offline: true
  };
}

async function renovarSesionOffline() {
  if (!SESION || !SESION.offline || !navigator.onLine) return;
  const hash = localStorage.getItem('hash_password');
  if (!hash) return;
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        token: CONFIG.TOKEN,
        accion: 'renovarSesionOffline',
        usuario: SESION.usuario,
        hash_password: hash
      })
    });
    const d = await r.json();
    if (d.ok) {
      guardarSesion({
        token_sesion: d.token_sesion,
        usuario: d.usuario,
        rol: d.rol,
        guardia: d.guardia,
        fecha_expiracion: d.fecha_expiracion,
        hash_password: hash,
        offline: false
      });
      sincronizarPendientes();
    }
  } catch (e) {
    console.warn(e);
  }
}

formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginMensaje.textContent = '';
  loginMensaje.className = 'mensaje';
  const usuario = loginUsuario.value.trim();
  const password = loginPassword.value;
  if (!usuario || !password) {
    loginMensaje.textContent = 'Completá usuario y contraseña';
    loginMensaje.className = 'mensaje error';
    return;
  }
  mostrarSpinner('Iniciando sesión...');
  let data;
  try {
    data = navigator.onLine ? await loginOnline(usuario, password) : await loginOffline(usuario, password);
  } catch (err) {
    try {
      data = await loginOffline(usuario, password);
    } catch (e2) {
      data = { ok: false, error: 'Error de conexión' };
    }
  }
  ocultarSpinner();
  if (!data.ok) {
    loginMensaje.textContent = data.error;
    loginMensaje.className = 'mensaje error';
    return;
  }
  guardarSesion({
    token_sesion: data.token_sesion,
    usuario: data.usuario,
    rol: data.rol,
    guardia: data.guardia,
    fecha_expiracion: data.fecha_expiracion,
    hash_password: data.hash_password,
    offline: !!data.offline
  });
  loginPassword.value = '';
  mostrarApp();
  await actualizarContador();
  if (navigator.onLine && !data.offline) {
    await sincronizarUsuarios();
    sincronizarPendientes();
  }
});

// ============================================================
// CERRAR SESIÓN
// ============================================================
btnCerrarSesion.addEventListener('click', async () => {
  if (!confirm('¿Cerrar sesión?')) return;
  if (SESION && SESION.token_sesion && !SESION.offline && navigator.onLine) {
    try {
      await fetch(CONFIG.URL_SERVIDOR, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'logout', token_sesion: SESION.token_sesion })
      });
    } catch (e) {}
  }
  detenerAutoActualizacion();  // ← AGREGAR ESTA LÍNEA
  borrarSesion();
  mostrarLogin();
});

// ============================================================
// CAMBIAR CONTRASEÑA
// ============================================================
btnCambiarPassword.addEventListener('click', () => {
  document.getElementById('form-password').reset();
  document.getElementById('modal-password-mensaje').textContent = '';
  // Resetear los ojos
  ['password-actual', 'password-nueva', 'password-repetir'].forEach((id) => {
    const input = document.getElementById(id);
    if (input) input.type = 'password';
  });
  ['btn-ojo-password-actual', 'btn-ojo-password-nueva', 'btn-ojo-password-repetir'].forEach((id) => {
    const btn = document.getElementById(id);
    if (btn) btn.textContent = '👁️';
  });
  abrirModal('modal-password');
  document.getElementById('password-actual').focus();
});

document.getElementById('form-password').addEventListener('submit', async (e) => {
  e.preventDefault();
  const actual = document.getElementById('password-actual').value;
  const nueva = document.getElementById('password-nueva').value;
  const repetir = document.getElementById('password-repetir').value;
  const msg = document.getElementById('modal-password-mensaje');
  if (nueva !== repetir) {
    msg.textContent = 'Las contraseñas no coinciden';
    msg.className = 'mensaje error';
    return;
  }
  if (nueva.length < 6) {
    msg.textContent = 'Mínimo 6 caracteres';
    msg.className = 'mensaje error';
    return;
  }
  if (!navigator.onLine) {
    msg.textContent = 'Sin conexión';
    msg.className = 'mensaje error';
    return;
  }
  mostrarSpinner('Cambiando contraseña...');
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        token: CONFIG.TOKEN,
        accion: 'cambiarPassword',
        token_sesion: SESION.token_sesion,
        password_actual: actual,
        password_nueva: nueva
      })
    });
    const d = await r.json();
    ocultarSpinner();
    if (!d.ok) {
      msg.textContent = d.error;
      msg.className = 'mensaje error';
      return;
    }
    const nuevoHash = await sha256(nueva);
    localStorage.setItem('hash_password', nuevoHash);
    if (SESION) SESION.hash_password = nuevoHash;
    msg.textContent = 'Contraseña actualizada';
    msg.className = 'mensaje ok';
    setTimeout(() => cerrarModal('modal-password'), 1200);
  } catch (err) {
    ocultarSpinner();
    msg.textContent = 'Error de conexión';
    msg.className = 'mensaje error';
  }
});

// ============================================================
// ESTADO DE CONEXIÓN
// ============================================================
function actualizarEstado() {
  if (navigator.onLine) {
    estadoConexion.textContent = 'Conectado';
    estadoConexion.className = 'estado conectado';
  } else {
    estadoConexion.textContent = 'Sin conexión';
    estadoConexion.className = 'estado desconectado';
  }
}

window.addEventListener('online', async () => {
  actualizarEstado();
  if (SESION) {
    await renovarSesionOffline();
    sincronizarPendientes();
  }
});
window.addEventListener('offline', actualizarEstado);

// ============================================================
// MENSAJES Y CONTADOR
// ============================================================
function mostrarMensaje(texto, tipo) {
  mensaje.textContent = texto;
  mensaje.className = 'mensaje ' + tipo;
  setTimeout(() => {
    mensaje.textContent = '';
    mensaje.className = 'mensaje';
  }, 5000);
}

async function actualizarContador() {
  try {
    const p = await contarPendientes();
    contadorPendientes.textContent = p + ' pendientes';
    contadorPendientes.className = 'contador' + (p === 0 ? ' cero' : '');
  } catch (e) {}
}

// ============================================================
// FORMULARIO DE VISITA
// ============================================================
function limpiarFormulario() {
  form.reset();
  campoGuardia.value = SESION ? (SESION.guardia || '') : '';
  campoDni.focus();
}
btnLimpiar.addEventListener('click', limpiarFormulario);

function parsearPDF417(texto) {
  if (!texto.includes('"') || texto.length < 30) return null;
  const idx = texto.indexOf('eyJ');
  let limpio = texto;
  if (idx > 0) limpio = texto.substring(0, idx).replace(/"$/, '');
  const p = limpio.split('"');
  if (p.length < 5) return null;
  let dni = '', sexo = '', fn = '';
  for (let i = 3; i <= 4; i++) {
    const v = (p[i] || '').trim();
    if (/^\d{7,8}$/.test(v)) dni = v;
    else if (/^[MF]$/i.test(v)) sexo = v.toUpperCase();
  }
  for (let i = 5; i <= 6; i++) {
    const v = (p[i] || '').trim();
    if (/^\d{2}-\d{2}-\d{2,4}$/.test(v)) {
      fn = v;
      break;
    }
  }
  return {
    apellido: (p[1] || '').trim(),
    nombre: (p[2] || '').trim(),
    dni,
    sexo,
    fechaNacimiento: fn
  };
}

let timerEscaneo = null;
let ultimoDniAutocompletado = ''; // para no repetir el autocompletado

campoDni.addEventListener('input', () => {
  if (timerEscaneo) clearTimeout(timerEscaneo);
  timerEscaneo = setTimeout(async () => {
    const v = campoDni.value;
    if (v.includes('"') && v.length > 30) {
      const d = parsearPDF417(v);
      if (d && d.dni) {
        campoApellido.value = d.apellido;
        campoNombre.value = d.nombre;
        campoDni.value = d.dni;
        await autocompletarPorDni(d.dni, 'pdf417');
        document.getElementById('motivo').focus();
      } else {
        mostrarMensaje('No se pudo leer el DNI', 'error');
      }
    }
  }, 150);
});

campoDni.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') e.preventDefault();
});

// Buscar cuando se escribe el DNI a mano (al salir del campo)
campoDni.addEventListener('blur', async () => {
  const dni = campoDni.value.trim();
  if (dni && /^\d{7,8}$/.test(dni) && dni !== ultimoDniAutocompletado) {
    await autocompletarPorDni(dni, 'manual');
  }
});

async function autocompletarPorDni(dni, origen) {
  if (!dni || !/^\d{7,8}$/.test(dni)) return;
  if (dni === ultimoDniAutocompletado) return; // ya lo hicimos
  ultimoDniAutocompletado = dni;

  try {
    const previos = await buscarPorDni(dni);
    if (previos.length === 0) {
      if (origen === 'pdf417') mostrarMensaje('DNI cargado (visitante nuevo)', 'ok');
      return;
    }

    const ultimo = previos[0]; // el más reciente

    // Autocompletar solo campos vacíos (para no pisar lo que ya puso el operador)
    if (!campoApellido.value && ultimo.apellido) campoApellido.value = ultimo.apellido;
    if (!campoNombre.value && ultimo.nombre) campoNombre.value = ultimo.nombre;
    if (!campoApellido.value) campoApellido.value = ultimo.apellido || '';
    if (!campoNombre.value) campoNombre.value = ultimo.nombre || '';

    const campoEmpresa = document.getElementById('empresa');
    if (campoEmpresa && !campoEmpresa.value && ultimo.empresa) campoEmpresa.value = ultimo.empresa;

    const campoPatente = document.getElementById('patente');
    if (campoPatente && !campoPatente.value && ultimo.patente) campoPatente.value = ultimo.patente;

    const campoOperador = document.getElementById('operador');
    if (campoOperador && !campoOperador.value && ultimo.operador) campoOperador.value = ultimo.operador;

    const campoVisitado = document.getElementById('visitado');
    if (campoVisitado && !campoVisitado.value && ultimo.visitado) campoVisitado.value = ultimo.visitado;

    // Autocompletar motivo (el que usó la última vez)
    const campoMotivo = document.getElementById('motivo');
    if (campoMotivo && !campoMotivo.value && ultimo.motivo) campoMotivo.value = ultimo.motivo;

    const veces = previos.length;
    const fechaUltima = formatearFecha(ultimo.fecha_hora);
    mostrarMensaje(
      'Visitante ya registrado (' + veces + ' ' + (veces === 1 ? 'vez' : 'veces') + ', última: ' + fechaUltima + '). Datos autocompletados.',
      'ok'
    );
  } catch (e) {
    console.warn('Error buscando DNI:', e);
  }
}

// ============================================================
// SINCRONIZACIÓN
// ============================================================
async function enviarAlServidor(registro) {
  if (!SESION || !SESION.token_sesion) throw new Error('Sin sesión');
  const r = await fetch(CONFIG.URL_SERVIDOR, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      token: CONFIG.TOKEN,
      accion: 'sincronizar',
      token_sesion: SESION.token_sesion,
      ...registro,
      id_equipo: ID_EQUIPO
    })
  });
  const d = await r.json();
  if (!d.ok) throw new Error(d.error);
  return d;
}

async function enviarRetiroAlServidor(reg) {
  if (!SESION || !SESION.token_sesion) throw new Error('Sin sesión');
  const r = await fetch(CONFIG.URL_SERVIDOR, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({
      token: CONFIG.TOKEN,
      accion: 'marcarRetiro',
      token_sesion: SESION.token_sesion,
      id_registro: reg.id_registro,
      fecha_hora_retiro: reg.fecha_hora_retiro,
      operador_retiro: reg.operador_retiro,
      guardia_retiro: reg.guardia_retiro
    })
  });
  const d = await r.json();
  if (!d.ok) throw new Error(d.error);
  return d;
}

let sincronizando = false;
async function sincronizarPendientes() {
  if (sincronizando || !navigator.onLine || !SESION) return;
  sincronizando = true;
  try {
    // 1) Subir registros nuevos
    const pend = await obtenerPendientes();
    for (const reg of pend) {
      try {
        await enviarAlServidor(reg);
        await marcarSincronizado(reg.id_registro);
      } catch (e) {}
    }

    // 2) Subir retiros pendientes
    const retiros = await obtenerRetirosPendientes();
    for (const reg of retiros) {
      try {
        await enviarRetiroAlServidor(reg);
        await marcarRetiroSincronizado(reg.id_registro);
      } catch (e) {}
    }

    await actualizarContador();
    await actualizarBadgePendientes();

    // Refrescar la vista activa si corresponde
    if (document.getElementById('vista-historial').classList.contains('activa')) {
      if (SESION.rol === 'admin' || SESION.rol === 'master') await cargarHistorialAdmin();
      else await cargarHistorialGuardia();
    }
    if (document.getElementById('vista-pendientes').classList.contains('activa')) {
      await cargarPendientes();
    }
  } finally {
    sincronizando = false;
  }
}

btnSincronizar.addEventListener('click', async () => {
  if (!navigator.onLine) {
    mostrarMensaje('Sin conexión', 'error');
    return;
  }
  const t = btnSincronizar.textContent;
  btnSincronizar.textContent = 'Sincronizando...';
  btnSincronizar.disabled = true;
  await sincronizarPendientes();
  btnSincronizar.textContent = t;
  btnSincronizar.disabled = false;
  mostrarMensaje('Sincronización terminada', 'ok');
});

// ============================================================
// REGISTRAR VISITA
// ============================================================
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!SESION) return;

  // Prevenir doble click: deshabilitar el botón
  const btnSubmit = form.querySelector('button[type="submit"]');
  if (btnSubmit && btnSubmit.disabled) return;
  if (btnSubmit) {
    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Registrando...';
  }

  try {
    const visita = {
      id_registro: 'REG-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8),
      fecha_hora: new Date().toISOString(),
      dni: campoDni.value.trim(),
      apellido: campoApellido.value.trim(),
      nombre: campoNombre.value.trim(),
      motivo: document.getElementById('motivo').value,
      visitado: document.getElementById('visitado').value.trim(),
      empresa: document.getElementById('empresa').value.trim(),
      patente: document.getElementById('patente').value.trim(),
      operador: document.getElementById('operador').value.trim(),
      guardia: SESION.guardia,
      estado_sync: 'pendiente'
    };
    if (!visita.dni || !visita.apellido || !visita.nombre || !visita.motivo || !visita.visitado || !visita.empresa || !visita.operador) {
      mostrarMensaje('Faltan campos', 'error');
      return;
    }
    try {
      await guardarRegistro(visita);
      if (navigator.onLine && !SESION.offline) {
        try {
          await enviarAlServidor(visita);
          await marcarSincronizado(visita.id_registro);
          mostrarMensaje('Registrada y sincronizada', 'ok');
        } catch (e) {
          mostrarMensaje('Guardada localmente', 'ok');
        }
      } else {
        mostrarMensaje('Guardada localmente (sin conexión)', 'ok');
      }
      limpiarFormulario();
      await actualizarContador();
    } catch (e) {
      mostrarMensaje('Error al guardar', 'error');
    }
  } finally {
    // Restaurar el botón siempre (aunque haya error)
    if (btnSubmit) {
      btnSubmit.disabled = false;
      btnSubmit.textContent = 'Registrar visita';
    }
  }
});

// ============================================================
// PESTAÑAS
// ============================================================
const pestanas = document.querySelectorAll('.pestana');
const vistas = {
  registrar: document.getElementById('vista-registrar'),
  pendientes: document.getElementById('vista-pendientes'),
  historial: document.getElementById('vista-historial'),
  admin: document.getElementById('vista-admin')
};
pestanas.forEach((p) => {
  p.addEventListener('click', () => {
    pestanas.forEach((x) => x.classList.remove('activa'));
    p.classList.add('activa');
    Object.values(vistas).forEach((v) => v.classList.remove('activa'));
    vistas[p.dataset.vista].classList.add('activa');
    if (p.dataset.vista === 'historial') prepararHistorial();
    if (p.dataset.vista === 'pendientes') cargarPendientes();
    if (p.dataset.vista === 'registrar') campoDni.focus();
    if (p.dataset.vista === 'admin') cargarUsuariosAdmin();
  });
});

// ============================================================
// HISTORIAL
// ============================================================
async function prepararHistorial() {
  const filtros = document.getElementById('filtros-admin');
  const selectGuardia = document.getElementById('filtro-guardia');
  const labelGuardia = document.querySelector('label[for="filtro-guardia"]');

  const esAdminOMaster = SESION && (SESION.rol === 'admin' || SESION.rol === 'master');

  if (esAdminOMaster) {
    // ADMIN + MASTER: ven todo
    filtros.style.display = 'flex';
    if (selectGuardia) selectGuardia.style.display = '';
    if (labelGuardia) labelGuardia.style.display = '';

    if (selectGuardia.options.length <= 1) {
      try {
        const r = await fetch(CONFIG.URL_SERVIDOR, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerGuardias', token_sesion: SESION.token_sesion })
        });
        const d = await r.json();
        if (d.ok && d.guardias) {
          d.guardias.forEach((g) => {
            const o = document.createElement('option');
            o.value = g.nombre;
            o.textContent = g.nombre;
            selectGuardia.appendChild(o);
          });
        }
      } catch (e) {}
    }
    await cargarHistorialAdmin();
  } else {
    // GUARDIA: ve solo lo suyo, con filtros de fecha
    filtros.style.display = 'flex';
    if (selectGuardia) selectGuardia.style.display = 'none';
    if (labelGuardia) labelGuardia.style.display = 'none';
    await cargarHistorialGuardia();
  }
}

async function cargarHistorialAdmin(offset, acumular) {
  if (offset === undefined) offset = 0;
  if (acumular === undefined) acumular = false;

  const lista = document.getElementById('lista-historial');
  const vacio = document.getElementById('historial-vacio');
  const contenedorMas = document.getElementById('contenedor-cargar-mas');
  const contador = document.getElementById('contador-historial');

  if (!acumular) {
    lista.innerHTML = '';
    offset = 0;
  }
  vacio.style.display = 'none';

  if (!navigator.onLine) {
    vacio.textContent = 'Sin conexión';
    vacio.style.display = 'block';
    registrosVisibles = [];
    totalRegistros = 0;
    offsetActual = 0;
    if (contador) contador.textContent = '';
    if (contenedorMas) contenedorMas.style.display = 'none';
    return;
  }

  mostrarSpinner(acumular ? 'Cargando más...' : 'Cargando registros...');
  try {
    const body = {
      token: CONFIG.TOKEN,
      accion: 'obtenerRegistros',
      token_sesion: SESION.token_sesion,
      filtro_guardia: document.getElementById('filtro-guardia').value,
      fecha_desde: document.getElementById('filtro-fecha-desde').value,
      fecha_hasta: document.getElementById('filtro-fecha-hasta').value,
      offset: offset,
      limite: LIMITE_HISTORIAL
    };
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!d.ok || !d.registros) {
      vacio.textContent = 'Error';
      vacio.style.display = 'block';
      return;
    }

    totalRegistros = d.total || d.registros.length;
    offsetActual = offset + d.registros.length;

    if (acumular) {
      registrosVisibles = registrosVisibles.concat(d.registros);
    } else {
      registrosVisibles = d.registros;
    }

    if (registrosVisibles.length === 0) {
      vacio.textContent = 'No hay registros';
      vacio.style.display = 'block';
      if (contador) contador.textContent = '(0)';
      if (contenedorMas) contenedorMas.style.display = 'none';
      return;
    }

    // Renderizar
    if (!acumular) lista.innerHTML = '';
    d.registros.forEach((reg) => lista.appendChild(crearTarjetaRegistro(reg)));

    // Contador
    if (contador) contador.textContent = '(' + totalRegistros + ')';

    // Botón "Cargar más"
    if (contenedorMas) {
      if (registrosVisibles.length < totalRegistros) {
        const restantes = totalRegistros - registrosVisibles.length;
        const btn = document.getElementById('btn-cargar-mas');
        btn.textContent = 'Cargar más (' + restantes + ' restantes)';
        contenedorMas.style.display = 'block';
      } else {
        contenedorMas.style.display = 'none';
      }
    }
  } catch (e) {
    vacio.textContent = 'Error de conexión';
    vacio.style.display = 'block';
  } finally {
    ocultarSpinner();
  }
}

async function cargarHistorialGuardia(offset, acumular) {
  if (offset === undefined) offset = 0;
  if (acumular === undefined) acumular = false;

  const lista = document.getElementById('lista-historial');
  const vacio = document.getElementById('historial-vacio');
  const contenedorMas = document.getElementById('contenedor-cargar-mas');
  const contador = document.getElementById('contador-historial');

  if (!acumular) {
    lista.innerHTML = '';
    offset = 0;
  }
  vacio.style.display = 'none';

  if (!navigator.onLine) {
    vacio.textContent = 'Sin conexión. Mostrando registros locales.';
    vacio.style.display = 'block';
    try {
      const regs = await obtenerRegistros();
      const propios = regs.filter((r) => r.guardia === SESION.guardia);
      registrosVisibles = propios;
      totalRegistros = propios.length;
      offsetActual = propios.length;
      if (propios.length > 0) {
        vacio.style.display = 'none';
        if (!acumular) lista.innerHTML = '';
        propios.forEach((r) => lista.appendChild(crearTarjetaRegistro(r)));
        if (contador) contador.textContent = '(' + totalRegistros + ')';
      } else {
        if (contador) contador.textContent = '(0)';
      }
      if (contenedorMas) contenedorMas.style.display = 'none';
    } catch (e) {}
    return;
  }

  mostrarSpinner(acumular ? 'Cargando más...' : 'Cargando registros...');
  try {
    const body = {
      token: CONFIG.TOKEN,
      accion: 'obtenerRegistrosGuardia',
      token_sesion: SESION.token_sesion,
      fecha_desde: document.getElementById('filtro-fecha-desde').value,
      fecha_hasta: document.getElementById('filtro-fecha-hasta').value,
      offset: offset,
      limite: LIMITE_HISTORIAL
    };
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!d.ok || !d.registros) {
      vacio.textContent = 'Error';
      vacio.style.display = 'block';
      return;
    }

    totalRegistros = d.total || d.registros.length;
    offsetActual = offset + d.registros.length;

    if (acumular) {
      registrosVisibles = registrosVisibles.concat(d.registros);
    } else {
      registrosVisibles = d.registros;
    }

    if (registrosVisibles.length === 0) {
      vacio.textContent = 'No hay registros';
      vacio.style.display = 'block';
      if (contador) contador.textContent = '(0)';
      if (contenedorMas) contenedorMas.style.display = 'none';
      return;
    }

    if (!acumular) lista.innerHTML = '';
    d.registros.forEach((reg) => lista.appendChild(crearTarjetaRegistro(reg)));

    if (contador) contador.textContent = '(' + totalRegistros + ')';

    if (contenedorMas) {
      if (registrosVisibles.length < totalRegistros) {
        const restantes = totalRegistros - registrosVisibles.length;
        const btn = document.getElementById('btn-cargar-mas');
        btn.textContent = 'Cargar más (' + restantes + ' restantes)';
        contenedorMas.style.display = 'block';
      } else {
        contenedorMas.style.display = 'none';
      }
    }
  } catch (e) {
    vacio.textContent = 'Error de conexión';
    vacio.style.display = 'block';
  } finally {
    ocultarSpinner();
  }
}

function crearTarjetaRegistro(r) {
  const t = document.createElement('div');
  t.className = 'tarjeta-registro ' + (r.estado_sync === 'sincronizado' ? 'sincronizado' : '');
  const fechaIngreso = formatearFecha(r.fecha_hora);
  const et = r.estado_sync === 'sincronizado'
    ? '<span class="etiqueta-sincronizado">Sincronizado</span>'
    : '<span class="etiqueta-pendiente">Pendiente</span>';

  let bloqueRetiro = '';
  if (r.estado_visita === 'retirado' && r.fecha_hora_retiro) {
    const fechaRetiro = formatearFecha(r.fecha_hora_retiro);
    bloqueRetiro = `<br><span class="info-retiro">↩ Retiró: ${fechaRetiro} · Operador: ${r.operador_retiro || '-'} · Guardia: ${r.guardia_retiro || '-'}</span>`;
  } else if (r.estado_visita === 'dentro') {
    bloqueRetiro = `<br><span class="info-dentro">⏳ Aún dentro del predio</span>`;
  }

  const esMaster = SESION && SESION.rol === 'master';
  const botonEliminar = esMaster
    ? `<div class="acciones-tarjeta-historial"><button class="btn-eliminar-visita" data-id="${r.id_registro}">🗑️ Eliminar</button></div>`
    : '';

  t.innerHTML = `<div class="linea1"><span>${r.apellido}, ${r.nombre}</span>${et}</div><div class="linea2">DNI ${r.dni} · ${r.motivo} · Ingresó: ${fechaIngreso}<br>Visita: ${r.visitado} · Empresa: ${r.empresa} · Operador: ${r.operador}<br><strong>Guardia ingreso: ${r.guardia}</strong>${bloqueRetiro}</div>${botonEliminar}`;

  const btnEliminar = t.querySelector('.btn-eliminar-visita');
  if (btnEliminar) {
    btnEliminar.addEventListener('click', () => abrirModalEliminarVisita(r));
  }
  return t;
}

// Botón "Cargar más"
const btnCargarMas = document.getElementById('btn-cargar-mas');
if (btnCargarMas) {
  btnCargarMas.addEventListener('click', async () => {
    if (SESION && SESION.rol === 'admin' || SESION.rol === 'master') {
      await cargarHistorialAdmin(offsetActual, true);
    } else {
      await cargarHistorialGuardia(offsetActual, true);
    }
  });
}

document.getElementById('btn-actualizar-historial').addEventListener('click', async () => {
  const b = document.getElementById('btn-actualizar-historial');
  const t = b.textContent;
  b.textContent = 'Actualizando...';
  b.disabled = true;
  if (SESION && SESION.rol === 'admin' || SESION.rol === 'master') await cargarHistorialAdmin();
  else await cargarHistorialGuardia();
  b.textContent = t;
  b.disabled = false;
});

document.getElementById('btn-aplicar-filtros').addEventListener('click', () => {
  if (SESION && SESION.rol === 'admin' || SESION.rol === 'master') cargarHistorialAdmin(0, false);
  else cargarHistorialGuardia(0, false);
});

document.getElementById('btn-limpiar-filtros').addEventListener('click', () => {
  if (fpDesde) fpDesde.clear();
  if (fpHasta) fpHasta.clear();
  document.getElementById('filtro-guardia').value = '';
  if (SESION && SESION.rol === 'admin' || SESION.rol === 'master') cargarHistorialAdmin(0, false);
  else cargarHistorialGuardia(0, false);
});

// ============================================================
// EXPORTAR CSV
// ============================================================
document.getElementById('btn-exportar-csv').addEventListener('click', async () => {
  if (!SESION) return;

  mostrarSpinner('Preparando CSV...');
  let todosLosRegistros = [];
  try {
    if (navigator.onLine) {
      // Pedir TODOS los registros del filtro (sin paginar)
      const body = {
        token: CONFIG.TOKEN,
        accion: (SESION.rol === 'admin' || SESION.rol === 'master') ? 'obtenerRegistros' : 'obtenerRegistrosGuardia',
        token_sesion: SESION.token_sesion,
        offset: 0,
        limite: 100000 // límite altísimo para traer todos
      };
      if (SESION.rol === 'admin' || SESION.rol === 'master') {
        body.filtro_guardia = document.getElementById('filtro-guardia').value;
      }
      body.fecha_desde = document.getElementById('filtro-fecha-desde').value;
      body.fecha_hasta = document.getElementById('filtro-fecha-hasta').value;

      const r = await fetch(CONFIG.URL_SERVIDOR, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify(body)
      });
      const d = await r.json();
      if (!d.ok || !d.registros) {
        ocultarSpinner();
        alert('Error al traer los registros del server');
        return;
      }
      todosLosRegistros = d.registros;
    } else {
      // Offline: usar los registros locales
      todosLosRegistros = registrosVisibles;
    }
  } catch (e) {
    ocultarSpinner();
    alert('Error de conexión al exportar');
    return;
  }
  ocultarSpinner();

  if (todosLosRegistros.length === 0) {
    alert('No hay registros para exportar');
    return;
  }

  const enc = [
    'Fecha y hora ingreso', 'DNI', 'Apellido', 'Nombre', 'Motivo', 'Visitado', 'Empresa', 'Patente', 'Operador ingreso', 'Guardia ingreso', 'Estado sync',
    'Estado visita', 'Fecha y hora retiro', 'Operador retiro', 'Guardia retiro'
  ];
  const esc = (v) => {
    const s = String(v == null ? '' : v);
    return (s.includes(';') || s.includes('"') || s.includes('\n')) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const fmt = (iso) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('es-AR', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false,
        timeZone: 'America/Argentina/Buenos_Aires'
      });
    } catch (e) {
      return String(iso);
    }
  };
  const filas = [enc.join(';')];
  todosLosRegistros.forEach((r) =>
    filas.push([
      esc(fmt(r.fecha_hora)),
      esc(r.dni),
      esc(r.apellido),
      esc(r.nombre),
      esc(r.motivo),
      esc(r.visitado),
      esc(r.empresa),
      esc(r.patente),
      esc(r.operador),
      esc(r.guardia),
      esc(r.estado_sync),
      esc(r.estado_visita || 'dentro'),
      esc(fmt(r.fecha_hora_retiro)),
      esc(r.operador_retiro || ''),
      esc(r.guardia_retiro || '')
    ].join(';'))
  );
  const csv = '\uFEFF' + filas.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const hoy = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `registros_${hoy.getFullYear()}-${p(hoy.getMonth() + 1)}-${p(hoy.getDate())}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
});

// ============================================================
// ARRANQUE
// ============================================================
window.addEventListener('load', async () => {
  initTema();
  initFlatpickr();
  actualizarEstado();
  const s = cargarSesion();
    if (s) {
    SESION = s;
    mostrarApp();
    await actualizarContador();
    if (navigator.onLine) {
      if (SESION.offline) await renovarSesionOffline();
      await sincronizarUsuarios();
      sincronizarPendientes().then(() => actualizarBadgePendientes());
    } else {
      actualizarBadgePendientes();
    }
  } else {
    mostrarLogin();
    if (navigator.onLine) await sincronizarUsuarios();
  }
});

// ============================================================
// ADMINISTRACIÓN
// ============================================================
function configurarPestanaAdmin() {
  const p = document.getElementById('pestana-admin');
  const esAdminOMaster = SESION && (SESION.rol === 'admin' || SESION.rol === 'master');
  if (esAdminOMaster) p.style.display = 'inline-block';
  else p.style.display = 'none';
  configurarBotonExportar();
}

const subpestanas = document.querySelectorAll('.subpestana');
const subvistas = {
  usuarios: document.getElementById('subvista-usuarios'),
  guardias: document.getElementById('subvista-guardias'),
  estadisticas: document.getElementById('subvista-estadisticas'),
  sistema: document.getElementById('subvista-sistema')
};
subpestanas.forEach((sp) => {
  sp.addEventListener('click', () => {
    subpestanas.forEach((s) => s.classList.remove('activa'));
    sp.classList.add('activa');
    Object.values(subvistas).forEach((v) => v.classList.remove('activa'));
    subvistas[sp.dataset.subvista].classList.add('activa');
    if (sp.dataset.subvista === 'usuarios') cargarUsuariosAdmin();
    if (sp.dataset.subvista === 'guardias') cargarGuardiasAdmin();
    if (sp.dataset.subvista === 'estadisticas') {
  // Limpiar filtros al entrar
  if (fpStatsDesde) fpStatsDesde.clear();
  if (fpStatsHasta) fpStatsHasta.clear();
  const selGuardia = document.getElementById('stats-guardia');
  const selMotivo = document.getElementById('stats-motivo');
  if (selGuardia) selGuardia.value = '';
  if (selMotivo) selMotivo.value = '';
  cargarEstadisticas();
}
    if (sp.dataset.subvista === 'sistema') actualizarCapacidad();
  });
});

// ============================================================
// USUARIOS (admin)
// ============================================================
async function cargarUsuariosAdmin() {
  const lista = document.getElementById('lista-usuarios');
  const vacio = document.getElementById('usuarios-vacio');
  lista.innerHTML = '';
  vacio.style.display = 'none';
  mostrarSpinner('Cargando usuarios...');
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerUsuarios' })
    });
    const d = await r.json();
    if (!d.ok || !d.usuarios) {
      vacio.textContent = 'Error';
      vacio.style.display = 'block';
      return;
    }
    if (d.usuarios.length === 0) {
      vacio.style.display = 'block';
      return;
    }
    d.usuarios.forEach((u) => {
  const t = document.createElement('div');
  t.className = 'tarjeta-admin ' + (u.estado !== 'activo' ? 'inactivo' : '');
  let er;
  if (u.rol === 'master') er = '<span class="etiqueta-master">Master</span>';
  else if (u.rol === 'admin') er = '<span class="etiqueta-admin">Admin</span>';
  else er = '<span class="etiqueta-guardia">Guardia</span>';
  const ee = u.estado !== 'activo' ? '<span class="etiqueta-inactivo">Inactivo</span>' : '';
  const propio = SESION && SESION.usuario === u.usuario;
  const soyMaster = SESION && SESION.rol === 'master';
  const objetivoEsMaster = u.rol === 'master';
  // Si el objetivo es master y yo no soy master → bloquear
  const bloquear = (objetivoEsMaster && !soyMaster);
  const altaFormateada = formatearFechaAlta(u.fecha_alta);
  const botonGestionar = (propio || bloquear) ? '' : `<button class="btn-gestionar-tarjeta" data-usuario="${u.usuario}" title="Renombrar">⚙️</button>`;
  const botonEditar = (propio || bloquear)
    ? `<button class="btn-editar-tarjeta" disabled>Editar</button>`
    : `<button class="btn-editar-tarjeta" data-usuario="${u.usuario}">Editar</button>`;
  t.innerHTML = `<div class="linea1"><span>${u.usuario}</span><div class="acciones-tarjeta">${er} ${ee}${botonEditar}${botonGestionar}</div></div><div class="linea2">Guardia: ${u.id_guardia || '-'}${altaFormateada ? ' · Alta: ' + altaFormateada : ''}</div>`;
  lista.appendChild(t);
});
    lista.querySelectorAll('.btn-editar-tarjeta').forEach((b) => b.addEventListener('click', () => {
      const u = d.usuarios.find((x) => x.usuario === b.dataset.usuario);
      if (u) abrirModalEditarUsuario(u);
    }));
  } catch (e) {
    vacio.textContent = 'Error de conexión';
    vacio.style.display = 'block';
  } finally {
    ocultarSpinner();
  }
  lista.querySelectorAll('.btn-gestionar-tarjeta').forEach((b) => b.addEventListener('click', () => {
  abrirModalGestionarUsuario(b.dataset.usuario);
}));
}

// ============================================================
// GUARDIAS (admin)
// ============================================================
async function cargarGuardiasAdmin() {
  const lista = document.getElementById('lista-guardias');
  const vacio = document.getElementById('guardias-vacio');
  lista.innerHTML = '';
  vacio.style.display = 'none';
  mostrarSpinner('Cargando guardias...');
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerGuardias', token_sesion: SESION.token_sesion })
    });
    const d = await r.json();
    if (!d.ok || !d.guardias) {
      vacio.textContent = 'Error';
      vacio.style.display = 'block';
      return;
    }
    if (d.guardias.length === 0) {
      vacio.style.display = 'block';
      return;
    }
    d.guardias.forEach((g) => {
      const t = document.createElement('div');
      t.className = 'tarjeta-admin ' + (g.estado !== 'activo' ? 'inactivo' : '');
      const ee = g.estado !== 'activo' ? '<span class="etiqueta-inactivo">Inactivo</span>' : '';
      t.innerHTML = `<div class="linea1"><span>${g.nombre}</span><div class="acciones-tarjeta">${ee}<button class="btn-editar-tarjeta" data-guardia="${g.id_guardia}">Editar</button></div></div><div class="linea2">ID: ${g.id_guardia} · Estado: ${g.estado} · Alta: ${g.fecha_alta || '-'}</div>`;
      lista.appendChild(t);
    });
    lista.querySelectorAll('.btn-editar-tarjeta').forEach((b) => b.addEventListener('click', () => {
      const g = d.guardias.find((x) => x.id_guardia === b.dataset.guardia);
      if (g) abrirModalEditarGuardia(g);
    }));
  } catch (e) {
    vacio.textContent = 'Error de conexión';
    vacio.style.display = 'block';
  } finally {
    ocultarSpinner();
  }
}

// ============================================================
// MODALES
// ============================================================
function abrirModal(id) {
  document.getElementById(id).style.display = 'flex';
}
function cerrarModal(id) {
  document.getElementById(id).style.display = 'none';
}
document.querySelectorAll('[data-cerrar-modal]').forEach((b) => {
  b.addEventListener('click', () => cerrarModal(b.dataset.cerrarModal));
});

// Modal guardia
document.getElementById('btn-nueva-guardia').addEventListener('click', () => {
  document.getElementById('titulo-modal-guardia').textContent = 'Nueva guardia';
  document.getElementById('guardia-id').value = '';
  document.getElementById('guardia-nombre').value = '';
  document.getElementById('campo-estado-guardia').style.display = 'none';
  document.getElementById('modal-guardia-mensaje').textContent = '';
  abrirModal('modal-guardia');
  document.getElementById('guardia-nombre').focus();
});

function abrirModalEditarGuardia(g) {
  document.getElementById('titulo-modal-guardia').textContent = 'Editar guardia';
  document.getElementById('guardia-id').value = g.id_guardia;
  document.getElementById('guardia-nombre').value = g.nombre;
  document.getElementById('guardia-estado').value = g.estado;
  document.getElementById('campo-estado-guardia').style.display = 'flex';
  document.getElementById('modal-guardia-mensaje').textContent = '';
  abrirModal('modal-guardia');
  document.getElementById('guardia-nombre').focus();
}

document.getElementById('form-guardia').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('guardia-id').value;
  const nombre = document.getElementById('guardia-nombre').value.trim();
  const estado = document.getElementById('guardia-estado').value;
  const msg = document.getElementById('modal-guardia-mensaje');
  if (!nombre) {
    msg.textContent = 'Falta el nombre';
    msg.className = 'mensaje error';
    return;
  }
  msg.textContent = 'Guardando...';
  msg.className = 'mensaje';
  const esEd = !!id;
  const body = esEd
    ? { token: CONFIG.TOKEN, accion: 'editarGuardia', token_sesion: SESION.token_sesion, id_guardia: id, nombre, estado }
    : { token: CONFIG.TOKEN, accion: 'crearGuardia', token_sesion: SESION.token_sesion, nombre };
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!d.ok) {
      msg.textContent = d.error;
      msg.className = 'mensaje error';
      return;
    }
    msg.textContent = esEd ? 'Guardia actualizada' : 'Guardia creada';
    msg.className = 'mensaje ok';
    setTimeout(() => {
      cerrarModal('modal-guardia');
      cargarGuardiasAdmin();
    }, 1000);
  } catch (err) {
    msg.textContent = 'Error de conexión';
    msg.className = 'mensaje error';
  }
});

// Modal usuario
document.getElementById('btn-nuevo-usuario').addEventListener('click', async () => {
  document.getElementById('titulo-modal-usuario').textContent = 'Nuevo usuario';
  document.getElementById('usuario-modo').value = 'crear';
  document.getElementById('usuario-nombre').value = '';
  document.getElementById('usuario-nombre').disabled = false;
  document.getElementById('usuario-password').value = '';
  document.getElementById('usuario-password').required = true;
  document.getElementById('campo-password-usuario').style.display = 'flex';
    // Resetear el ojo de la contraseña
  const inputPass = document.getElementById('usuario-password');
  if (inputPass) inputPass.type = 'password';
  const ojoPass = document.getElementById('btn-ojo-usuario-password');
  if (ojoPass) ojoPass.textContent = '👁️';
  document.getElementById('usuario-rol').value = 'guardia';
  document.getElementById('campo-estado-usuario').style.display = 'none';
  document.getElementById('modal-usuario-mensaje').textContent = '';
    // Ocultar la opción "Master" si no soy master
  const opcionMaster = document.getElementById('opcion-rol-master');
  if (opcionMaster) {
    opcionMaster.style.display = (SESION && SESION.rol === 'master') ? '' : 'none';
  }
  const sel = document.getElementById('usuario-guardia');
  sel.innerHTML = '<option value="">Cargando...</option>';
  abrirModal('modal-usuario');
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerGuardias', token_sesion: SESION.token_sesion })
    });
    const d = await r.json();
    if (d.ok && d.guardias) {
      sel.innerHTML = '<option value="">Seleccionar...</option>';
      d.guardias.filter((g) => g.estado === 'activo').forEach((g) => {
        const o = document.createElement('option');
        o.value = g.nombre;
        o.textContent = g.nombre;
        sel.appendChild(o);
      });
    } else {
      sel.innerHTML = '<option value="">Error</option>';
    }
  } catch (e) {
    sel.innerHTML = '<option value="">Error</option>';
  }
  document.getElementById('usuario-nombre').focus();
});

async function abrirModalEditarUsuario(u) {
  document.getElementById('titulo-modal-usuario').textContent = 'Editar usuario';
  document.getElementById('usuario-modo').value = 'editar';
  document.getElementById('usuario-nombre').value = u.usuario;
  document.getElementById('usuario-nombre').disabled = true;
  document.getElementById('usuario-password').value = '';
  document.getElementById('usuario-password').required = false;
  document.getElementById('campo-password-usuario').style.display = 'flex';
  document.getElementById('usuario-rol').value = u.rol;
  document.getElementById('usuario-estado').value = u.estado;
  document.getElementById('campo-estado-usuario').style.display = 'flex';
  document.getElementById('campo-password-usuario').style.display = 'flex';
  // Resetear el ojo de la contraseña
  const inputPass = document.getElementById('usuario-password');
  if (inputPass) inputPass.type = 'password';
  const ojoPass = document.getElementById('btn-ojo-usuario-password');
  if (ojoPass) ojoPass.textContent = '👁️';
   document.getElementById('modal-usuario-mensaje').textContent = '';
  const sel = document.getElementById('usuario-guardia');
  sel.innerHTML = '<option value="">Cargando...</option>';
  abrirModal('modal-usuario');
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerGuardias', token_sesion: SESION.token_sesion })
    });
    const d = await r.json();
    if (d.ok && d.guardias) {
      sel.innerHTML = '<option value="">Seleccionar...</option>';
      d.guardias.forEach((g) => {
        const o = document.createElement('option');
        o.value = g.nombre;
        o.textContent = g.nombre + (g.estado !== 'activo' ? ' (inactiva)' : '');
        if (g.nombre === u.id_guardia) o.selected = true;
        sel.appendChild(o);
      });
    } else {
      sel.innerHTML = '<option value="">Error</option>';
    }
  } catch (e) {
    sel.innerHTML = '<option value="">Error</option>';
  }
}

document.getElementById('form-usuario').addEventListener('submit', async (e) => {
  e.preventDefault();
  const modo = document.getElementById('usuario-modo').value;
  const usuario = document.getElementById('usuario-nombre').value.trim();
  const password = document.getElementById('usuario-password').value;
  const rol = document.getElementById('usuario-rol').value;
  const idG = document.getElementById('usuario-guardia').value;
  const estado = document.getElementById('usuario-estado').value;
  const msg = document.getElementById('modal-usuario-mensaje');
  if (!usuario || !idG) {
    msg.textContent = 'Complete todos los campos';
    msg.className = 'mensaje error';
    return;
  }
  if (modo === 'crear' && (!password || password.length < 6)) {
    msg.textContent = 'Mínimo 6 caracteres';
    msg.className = 'mensaje error';
    return;
  }
  if (modo === 'editar' && password && password.length < 6) {
    msg.textContent = 'Mínimo 6 caracteres';
    msg.className = 'mensaje error';
    return;
  }
  msg.textContent = 'Guardando...';
  msg.className = 'mensaje';
  const accion = modo === 'crear' ? 'crearUsuario' : 'editarUsuario';
  const body = modo === 'crear'
    ? { token: CONFIG.TOKEN, accion, token_sesion: SESION.token_sesion, usuario, password, rol, id_guardia: idG }
    : { token: CONFIG.TOKEN, accion, token_sesion: SESION.token_sesion, usuario, rol, id_guardia: idG, estado, password: password || '' };
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!d.ok) {
      msg.textContent = d.error;
      msg.className = 'mensaje error';
      return;
    }
    msg.textContent = modo === 'crear' ? 'Usuario creado' : 'Usuario actualizado';
    msg.className = 'mensaje ok';
    setTimeout(() => {
      cerrarModal('modal-usuario');
      cargarUsuariosAdmin();
      sincronizarUsuarios();
    }, 1000);
  } catch (err) {
    msg.textContent = 'Error de conexión';
    msg.className = 'mensaje error';
  }
});

document.getElementById('btn-actualizar-usuarios').addEventListener('click', cargarUsuariosAdmin);
document.getElementById('btn-actualizar-guardias').addEventListener('click', cargarGuardiasAdmin);

// ============================================================
// CARGA MASIVA
// ============================================================
let filasCargaMasiva = [];

document.getElementById('btn-carga-masiva').addEventListener('click', () => {
  document.getElementById('carga-texto').value = '';
  document.getElementById('carga-mensaje').textContent = '';
  document.getElementById('paso-pegar').style.display = 'block';
  document.getElementById('paso-revisar').style.display = 'none';
  filasCargaMasiva = [];
  abrirModal('modal-carga-masiva');
  document.getElementById('carga-texto').focus();
});

document.getElementById('btn-procesar-carga').addEventListener('click', async () => {
  const texto = document.getElementById('carga-texto').value.trim();
  const msg = document.getElementById('carga-mensaje');
  if (!texto) {
    msg.textContent = 'Pegá o escaneá al menos un DNI';
    msg.className = 'mensaje error';
    return;
  }
  const lineas = texto.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
  let regsLocales = [];
  try {
    regsLocales = await obtenerRegistros();
  } catch (e) {}
  const dnis = new Set(regsLocales.map((r) => r.dni));
  filasCargaMasiva = [];
  lineas.forEach((l) => {
    if (l.includes('"')) {
      const d = parsearPDF417(l);
      if (d && d.dni) filasCargaMasiva.push({ dni: d.dni, apellido: d.apellido, nombre: d.nombre, duplicado: dnis.has(d.dni) });
    } else {
      const s = l.replace(/\D/g, '');
      if (s.length >= 7 && s.length <= 8) filasCargaMasiva.push({ dni: s, apellido: '', nombre: '', duplicado: dnis.has(s) });
    }
  });
  if (filasCargaMasiva.length === 0) {
    msg.textContent = 'No se pudieron interpretar';
    msg.className = 'mensaje error';
    return;
  }
  renderizarTablaCargaMasiva();
  document.getElementById('paso-pegar').style.display = 'none';
  document.getElementById('paso-revisar').style.display = 'block';
  document.getElementById('carga-motivo').value = '';
  document.getElementById('carga-visitado').value = '';
  document.getElementById('carga-empresa').value = '';
  document.getElementById('carga-patente').value = '';
  document.getElementById('carga-mensaje-2').textContent = '';
  document.getElementById('carga-operador').value = document.getElementById('operador').value.trim();
});

function renderizarTablaCargaMasiva() {
  const tb = document.getElementById('tabla-carga-body');
  tb.innerHTML = '';
  filasCargaMasiva.forEach((f, i) => {
    const tr = document.createElement('tr');
    if (f.duplicado) tr.className = 'fila-duplicada';
    tr.innerHTML = `<td>${i + 1}</td><td><input type="text" data-campo="dni" data-index="${i}" value="${f.dni}" maxlength="8"></td><td><input type="text" data-campo="apellido" data-index="${i}" value="${f.apellido}"></td><td><input type="text" data-campo="nombre" data-index="${i}" value="${f.nombre}"></td><td><button type="button" class="btn-eliminar-fila" data-index="${i}">×</button>${f.duplicado ? '<div class="aviso-duplicado">⚠️ Ya registrado</div>' : ''}</td>`;
    tb.appendChild(tr);
  });
  tb.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', (e) => {
    filasCargaMasiva[+e.target.dataset.index][e.target.dataset.campo] = e.target.value;
  }));
  tb.querySelectorAll('.btn-eliminar-fila').forEach((b) => b.addEventListener('click', () => {
    filasCargaMasiva.splice(+b.dataset.index, 1);
    renderizarTablaCargaMasiva();
  }));
}

document.getElementById('btn-volver-carga').addEventListener('click', () => {
  document.getElementById('paso-revisar').style.display = 'none';
  document.getElementById('paso-pegar').style.display = 'block';
});

document.getElementById('btn-registrar-todos').addEventListener('click', async () => {
  const msg = document.getElementById('carga-mensaje-2');
  if (filasCargaMasiva.length === 0) {
    msg.textContent = 'No hay visitantes';
    msg.className = 'mensaje error';
    return;
  }
  for (let i = 0; i < filasCargaMasiva.length; i++) {
    if (!filasCargaMasiva[i].dni || filasCargaMasiva[i].dni.length < 7) {
      msg.textContent = 'Fila ' + (i + 1) + ': DNI inválido';
      msg.className = 'mensaje error';
      return;
    }
  }
  const motivo = document.getElementById('carga-motivo').value;
  const visitado = document.getElementById('carga-visitado').value.trim();
  const empresa = document.getElementById('carga-empresa').value.trim();
  const patente = document.getElementById('carga-patente').value.trim();
  const operador = document.getElementById('carga-operador').value.trim();
  if (!motivo || !visitado || !empresa || !operador) {
    msg.textContent = 'Complete los campos comunes';
    msg.className = 'mensaje error';
    return;
  }
  mostrarSpinner('Registrando ' + filasCargaMasiva.length + ' visitantes...');
  const fecha = new Date().toISOString();
  let regs = 0, env = 0;
  try {
    for (const f of filasCargaMasiva) {
      const v = {
        id_registro: 'REG-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8),
        fecha_hora: fecha,
        dni: f.dni,
        apellido: f.apellido || '',
        nombre: f.nombre || '',
        motivo,
        visitado,
        empresa,
        patente,
        operador,
        guardia: SESION.guardia,
        estado_sync: 'pendiente'
      };
      await guardarRegistro(v);
      regs++;
      if (navigator.onLine && !SESION.offline) {
        try {
          await enviarAlServidor(v);
          await marcarSincronizado(v.id_registro);
          env++;
        } catch (e) {}
      }
    }
    await actualizarContador();
    ocultarSpinner();
    msg.textContent = 'Registrados: ' + regs + ' (enviados: ' + env + ')';
    msg.className = 'mensaje ok';
    setTimeout(() => {
      cerrarModal('modal-carga-masiva');
      filasCargaMasiva = [];
      mostrarMensaje('Carga masiva completada', 'ok');
    }, 2000);
  } catch (e) {
    ocultarSpinner();
    msg.textContent = 'Error: ' + e.message;
    msg.className = 'mensaje error';
  }
});

// ============================================================
// ESTADÍSTICAS
// ============================================================
async function cargarEstadisticas() {
  const sel = document.getElementById('stats-guardia');
  if (sel.options.length <= 1) {
    try {
      const r = await fetch(CONFIG.URL_SERVIDOR, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerGuardias', token_sesion: SESION.token_sesion })
      });
      const d = await r.json();
      if (d.ok && d.guardias) {
        d.guardias.forEach((g) => {
          const o = document.createElement('option');
          o.value = g.nombre;
          o.textContent = g.nombre;
          sel.appendChild(o);
        });
      }
    } catch (e) {}
  }
  await actualizarEstadisticas();
}

async function actualizarEstadisticas() {
  if (!navigator.onLine) {
    document.getElementById('stats-total').textContent = '—';
    return;
  }
  mostrarSpinner('Calculando estadísticas...');
  try {
    const body = {
      token: CONFIG.TOKEN,
      accion: 'obtenerRegistros',
      token_sesion: SESION.token_sesion,
      filtro_guardia: document.getElementById('stats-guardia').value,
      fecha_desde: document.getElementById('stats-desde').value,
      fecha_hasta: document.getElementById('stats-hasta').value,
      limite: 100000
    };
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify(body)
    });
    const d = await r.json();
    if (!d.ok || !d.registros) {
      ocultarSpinner();
      return;
    }
    const regs = d.registros;

    document.getElementById('stats-total').textContent = regs.length;
    document.getElementById('stats-unicos').textContent = new Set(regs.map((r) => r.dni)).size;
    document.getElementById('stats-guardias').textContent = new Set(regs.map((r) => r.guardia)).size;

    const porDia = {};
    regs.forEach((r) => {
      const f = String(r.fecha_hora).substring(0, 10);
      porDia[f] = (porDia[f] || 0) + 1;
    });
    const dias = Object.keys(porDia).sort();
    const valoresDias = dias.map((k) => porDia[k]);

    const porGuardia = {};
    regs.forEach((r) => {
      porGuardia[r.guardia] = (porGuardia[r.guardia] || 0) + 1;
    });

    const porMotivo = {};
    regs.forEach((r) => {
      porMotivo[r.motivo] = (porMotivo[r.motivo] || 0) + 1;
    });

    const esOscuro = document.body.classList.contains('dark-mode');
    const colorTexto = esOscuro ? '#E8EEF0' : '#1A2B32';
    const colorGrilla = esOscuro ? '#2E454F' : '#DDE3E6';
    const colorAcento = esOscuro ? COLORES_OCASA.acentoClaro : COLORES_OCASA.acento;
    const colorAcentoBg = esOscuro ? 'rgba(77,208,214,0.15)' : 'rgba(60,185,191,0.15)';

    if (chartDias) chartDias.destroy();
    if (chartGuardias) chartGuardias.destroy();
    if (chartMotivos) chartMotivos.destroy();

    chartDias = new Chart(document.getElementById('grafico-dias'), {
      type: 'line',
      data: {
        labels: dias,
        datasets: [{
          label: 'Visitas',
          data: valoresDias,
          borderColor: colorAcento,
          backgroundColor: colorAcentoBg,
          fill: true,
          tension: 0.3,
          borderWidth: 2,
          pointBackgroundColor: colorAcento,
          pointRadius: 4
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: colorTexto }, grid: { color: colorGrilla } },
          y: { ticks: { color: colorTexto }, grid: { color: colorGrilla }, beginAtZero: true }
        }
      }
    });

    chartGuardias = new Chart(document.getElementById('grafico-guardias'), {
      type: 'doughnut',
      data: {
        labels: Object.keys(porGuardia),
        datasets: [{
          data: Object.values(porGuardia),
          backgroundColor: PALETA_GUARDIAS,
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: colorTexto } } }
      }
    });

    chartMotivos = new Chart(document.getElementById('grafico-motivos'), {
      type: 'doughnut',
      data: {
        labels: Object.keys(porMotivo),
        datasets: [{
          data: Object.values(porMotivo),
          backgroundColor: PALETA_MOTIVOS,
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: colorTexto } } }
      }
    });
  } catch (e) {
    console.warn(e);
  } finally {
    ocultarSpinner();
  }
}

document.getElementById('btn-actualizar-stats').addEventListener('click', actualizarEstadisticas);
document.getElementById('stats-guardia').addEventListener('change', () => {
  if (timerFiltro) clearTimeout(timerFiltro);
  timerFiltro = setTimeout(actualizarEstadisticas, 300);
});

// ============================================================
// ============================================================
// PENDIENTES Y RETIRO
// ============================================================
let pendientesVisibles = [];

async function actualizarBadgePendientes() {
  if (!badgePendientes) return;
  try {
    let cantidad = 0;
    if (navigator.onLine && SESION && !SESION.offline) {
      // Online: contamos los que devuelve el server
      const r = await fetch(CONFIG.URL_SERVIDOR, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerPendientes', token_sesion: SESION.token_sesion })
      });
      const d = await r.json();
      if (d.ok && d.pendientes) cantidad = d.pendientes.length;
    } else {
      // Offline: contamos los locales con estado 'dentro'
      const locales = await obtenerPendientesLocales();
      cantidad = locales.length;
    }
    if (cantidad > 0) {
      badgePendientes.textContent = cantidad;
      badgePendientes.style.display = 'inline-block';
    } else {
      badgePendientes.style.display = 'none';
    }
  } catch (e) {
    badgePendientes.style.display = 'none';
  }
}

async function cargarPendientes() {
  const lista = document.getElementById('lista-pendientes');
  const vacio = document.getElementById('pendientes-vacio');
  lista.innerHTML = '';
  vacio.style.display = 'none';
  pendientesVisibles = [];

  // 1) Offline: solo IndexedDB
  if (!navigator.onLine) {
    try {
      const locales = await obtenerPendientesLocales();
      const filtrados = (SESION && (SESION.rol === 'admin' || SESION.rol === 'master'))
        ? locales
        : locales.filter((r) => r.guardia === SESION.guardia);
      pendientesVisibles = filtrados;
      if (filtrados.length === 0) {
        vacio.textContent = 'No hay visitas pendientes (sin conexión).';
        vacio.style.display = 'block';
        return;
      }
      filtrados.forEach((r) => lista.appendChild(crearTarjetaPendiente(r)));
    } catch (e) {
      vacio.textContent = 'Error al leer locales';
      vacio.style.display = 'block';
    }
    return;
  }

  // 2) Online: pedimos al server
  mostrarSpinner('Cargando pendientes...');
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerPendientes', token_sesion: SESION.token_sesion })
    });
    const d = await r.json();
    if (!d.ok || !d.pendientes) {
      vacio.textContent = 'Error';
      vacio.style.display = 'block';
      return;
    }
    pendientesVisibles = d.pendientes;
    if (d.pendientes.length === 0) {
      vacio.textContent = 'No hay visitas pendientes de retiro.';
      vacio.style.display = 'block';
      return;
    }
    d.pendientes.forEach((r) => lista.appendChild(crearTarjetaPendiente(r)));
    await actualizarBadgePendientes();
  } catch (e) {
    vacio.textContent = 'Error de conexión';
    vacio.style.display = 'block';
  } finally {
    ocultarSpinner();
  }
}

function abrirModalRetiro(registro) {
  document.getElementById('retiro-id-registro').value = registro.id_registro;
  document.getElementById('retiro-operador').value = document.getElementById('operador').value.trim() || '';
  document.getElementById('retiro-mensaje').textContent = '';
  const fecha = formatearFecha(registro.fecha_hora);
  document.getElementById('retiro-info').innerHTML = `
    <p><strong>${registro.apellido}, ${registro.nombre}</strong></p>
    <p>DNI ${registro.dni} · ${registro.motivo}</p>
    <p>Visita: ${registro.visitado} · Empresa: ${registro.empresa}</p>
    <p>Ingresó: ${fecha} · Guardia: ${registro.guardia}</p>
  `;
  abrirModal('modal-retiro');
  document.getElementById('retiro-operador').focus();
}

document.getElementById('form-retiro').addEventListener('submit', async (e) => {
  e.preventDefault();
  const idRegistro = document.getElementById('retiro-id-registro').value;
  const operadorRetiro = document.getElementById('retiro-operador').value.trim();
  const msg = document.getElementById('retiro-mensaje');
  if (!operadorRetiro) {
    msg.textContent = 'Falta el nombre del vigilador';
    msg.className = 'mensaje error';
    return;
  }
  const ahora = new Date().toISOString();
  const datosRetiro = {
    fecha_hora_retiro: ahora,
    operador_retiro: operadorRetiro,
    guardia_retiro: SESION.guardia || ''
  };

  // 1) Guardamos localmente siempre (funciona offline)
  try {
    await marcarRetiroLocal(idRegistro, datosRetiro);
  } catch (e) {
    msg.textContent = 'Error al guardar localmente';
    msg.className = 'mensaje error';
    return;
  }

  // 2) Si hay red + sesión online, intentamos subir ya
  if (navigator.onLine && SESION && !SESION.offline) {
    try {
      await enviarRetiroAlServidor({
        id_registro: idRegistro,
        ...datosRetiro
      });
      await marcarRetiroSincronizado(idRegistro);
      msg.textContent = 'Retiro registrado y sincronizado';
      msg.className = 'mensaje ok';
    } catch (e) {
      msg.textContent = 'Retiro guardado localmente (se sincronizará)';
      msg.className = 'mensaje ok';
    }
  } else {
    msg.textContent = 'Retiro guardado localmente (sin conexión)';
    msg.className = 'mensaje ok';
  }

  setTimeout(async () => {
    cerrarModal('modal-retiro');
    await cargarPendientes();
    await actualizarBadgePendientes();
  }, 1000);
});

document.getElementById('btn-actualizar-pendientes').addEventListener('click', cargarPendientes);
// ============================================================
// TOGGLE MOSTRAR/OCULTAR CONTRASEÑA (LOGIN)
// ============================================================
const btnTogglePassword = document.getElementById('btn-toggle-password');
const inputLoginPassword = document.getElementById('login-password');

if (btnTogglePassword && inputLoginPassword) {
  btnTogglePassword.addEventListener('click', (e) => {
    e.preventDefault();
    const esPassword = inputLoginPassword.type === 'password';
    inputLoginPassword.type = esPassword ? 'text' : 'password';
    btnTogglePassword.textContent = esPassword ? '🙈' : '👁️';
  });
}
// ============================================================
// TOGGLE MOSTRAR/OCULTAR CONTRASEÑA (MODAL USUARIO)
// ============================================================
const btnOjoUsuario = document.getElementById('btn-ojo-usuario-password');
const inputUsuarioPassword = document.getElementById('usuario-password');

if (btnOjoUsuario && inputUsuarioPassword) {
  btnOjoUsuario.addEventListener('click', (e) => {
    e.preventDefault();
    const esPassword = inputUsuarioPassword.type === 'password';
    inputUsuarioPassword.type = esPassword ? 'text' : 'password';
    btnOjoUsuario.textContent = esPassword ? '🙈' : '👁️';
  });
}
// ============================================================
// TOGGLE MOSTRAR/OCULTAR CONTRASEÑA (MODAL CAMBIAR CONTRASEÑA)
// ============================================================
function configurarOjo(inputId, botonId) {
  const input = document.getElementById(inputId);
  const boton = document.getElementById(botonId);
  if (!input || !boton) return;
  boton.addEventListener('click', (e) => {
    e.preventDefault();
    const esPassword = input.type === 'password';
    input.type = esPassword ? 'text' : 'password';
    boton.textContent = esPassword ? '🙈' : '👁️';
  });
}

configurarOjo('password-actual', 'btn-ojo-password-actual');
configurarOjo('password-nueva', 'btn-ojo-password-nueva');
configurarOjo('password-repetir', 'btn-ojo-password-repetir');

// ============================================================
// EXPORTAR ESTADÍSTICAS A PDF
// ============================================================
document.getElementById('btn-exportar-pdf').addEventListener('click', async () => {
  if (!navigator.onLine) {
    alert('Necesitás conexión para exportar');
    return;
  }
  if (typeof window.jspdf === 'undefined' || typeof html2canvas === 'undefined') {
    alert('Las librerías de PDF no cargaron. Recargá la página.');
    return;
  }

  mostrarSpinner('Generando PDF...');
  try {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4');
    const anchoPagina = 210;

    // 1) Encabezado
    pdf.setFillColor(60, 185, 191);
    pdf.rect(0, 0, anchoPagina, 20, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(16);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Reporte de Estadísticas', 14, 13);

    // 2) Info de filtros
    pdf.setTextColor(60, 60, 60);
    pdf.setFontSize(9);
    pdf.setFont('helvetica', 'normal');
    const hoy = new Date().toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
      timeZone: 'America/Argentina/Buenos_Aires'
    });
    const desde = document.getElementById('stats-desde').value || 'Sin filtro';
    const hasta = document.getElementById('stats-hasta').value || 'Sin filtro';
    const guardia = document.getElementById('stats-guardia').value || 'Todas';
    pdf.text('Generado: ' + hoy, 14, 28);
    pdf.text('Filtro desde: ' + desde + '   |   Hasta: ' + hasta + '   |   Guardia: ' + guardia, 14, 33);

    // 3) Números principales (tarjetas)
    const total = document.getElementById('stats-total').textContent;
    const unicos = document.getElementById('stats-unicos').textContent;
    const guardias = document.getElementById('stats-guardias').textContent;

    pdf.setFillColor(244, 246, 247);
    pdf.roundedRect(14, 40, 58, 20, 3, 3, 'F');
    pdf.roundedRect(76, 40, 58, 20, 3, 3, 'F');
    pdf.roundedRect(138, 40, 58, 20, 3, 3, 'F');

    pdf.setTextColor(60, 185, 191);
    pdf.setFontSize(18);
    pdf.setFont('helvetica', 'bold');
    pdf.text(String(total), 43, 50, { align: 'center' });
    pdf.text(String(unicos), 105, 50, { align: 'center' });
    pdf.text(String(guardias), 167, 50, { align: 'center' });

    pdf.setTextColor(94, 110, 118);
    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'normal');
    pdf.text('Total visitas', 43, 56, { align: 'center' });
    pdf.text('Visitantes únicos', 105, 56, { align: 'center' });
    pdf.text('Guardias activas', 167, 56, { align: 'center' });

    // 4) Gráficos (capturar cada canvas como imagen)
    pdf.setFontSize(11);
    pdf.setTextColor(26, 43, 50);
    pdf.setFont('helvetica', 'bold');

    // Gráfico de días (ancho completo)
    const canvasDias = document.getElementById('grafico-dias');
    if (canvasDias) {
      const imgDias = await html2canvas(canvasDias, { backgroundColor: '#ffffff', scale: 2 });
      const imgData = imgDias.toDataURL('image/png');
      pdf.text('Visitas por día', 14, 72);
      pdf.addImage(imgData, 'PNG', 14, 76, 182, 60);
    }

    // Gráficos de dona (mitad y mitad)
    const canvasGuardias = document.getElementById('grafico-guardias');
    const canvasMotivos = document.getElementById('grafico-motivos');

    if (canvasGuardias) {
      const imgG = await html2canvas(canvasGuardias, { backgroundColor: '#ffffff', scale: 2 });
      pdf.text('Por guardia', 14, 148);
      pdf.addImage(imgG.toDataURL('image/png'), 'PNG', 14, 152, 90, 70);
    }
    if (canvasMotivos) {
      const imgM = await html2canvas(canvasMotivos, { backgroundColor: '#ffffff', scale: 2 });
      pdf.text('Por motivo', 106, 148);
      pdf.addImage(imgM.toDataURL('image/png'), 'PNG', 106, 152, 90, 70);
    }

    // 5) Pie de página
    pdf.setFontSize(7);
    pdf.setTextColor(150, 150, 150);
    pdf.text('Registro de Visitas - OCASA', 14, 290);
    pdf.text('Página 1 de 1', anchoPagina - 14, 290, { align: 'right' });

    // 6) Guardar
    const fechaArchivo = new Date().toISOString().substring(0, 10);
    pdf.save(`estadisticas_${fechaArchivo}.pdf`);

    ocultarSpinner();
    mostrarMensaje('PDF generado correctamente', 'ok');
  } catch (e) {
    ocultarSpinner();
    console.error('Error generando PDF:', e);
    alert('Error al generar el PDF: ' + e.message);
  }
});
// ============================================================
// GESTIONAR USUARIO (renombrar)
// ============================================================
let usuarioAGestionar = null;

function abrirModalGestionarUsuario(usuario) {
  if (!SESION || (SESION.rol !== 'admin' && SESION.rol !== 'master')) {
    alert('Solo administradores pueden gestionar usuarios');
    return;
  }
  if (usuario === SESION.usuario) {
    alert('No podés gestionar tu propio usuario');
    return;
  }
  usuarioAGestionar = usuario;
  document.getElementById('gestionar-usuario-actual').value = usuario;
  document.getElementById('gestionar-usuario-nuevo').value = '';
  document.getElementById('gestionar-usuario-mensaje').textContent = '';
  abrirModal('modal-gestionar-usuario');
}

document.getElementById('btn-cambiar-nombre-usuario').addEventListener('click', async () => {
  if (!usuarioAGestionar) return;
  const nuevo = document.getElementById('gestionar-usuario-nuevo').value.trim();
  const msg = document.getElementById('gestionar-usuario-mensaje');
  if (!nuevo) {
    msg.textContent = 'Escribí el nuevo nombre';
    msg.className = 'mensaje error';
    return;
  }
  if (nuevo === usuarioAGestionar) {
    msg.textContent = 'El nombre nuevo es igual al actual';
    msg.className = 'mensaje error';
    return;
  }
  if (!navigator.onLine) {
    msg.textContent = 'Necesitás conexión';
    msg.className = 'mensaje error';
    return;
  }
  msg.textContent = 'Renombrando...';
  msg.className = 'mensaje';
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        token: CONFIG.TOKEN,
        accion: 'cambiarNombreUsuario',
        token_sesion: SESION.token_sesion,
        usuario_viejo: usuarioAGestionar,
        usuario_nuevo: nuevo
      })
    });
    const d = await r.json();
    if (!d.ok) {
      msg.textContent = d.error || 'Error';
      msg.className = 'mensaje error';
      return;
    }
    msg.textContent = 'Renombrado a "' + nuevo + '"';
    msg.className = 'mensaje ok';
    setTimeout(() => {
      cerrarModal('modal-gestionar-usuario');
      usuarioAGestionar = null;
      cargarUsuariosAdmin();
      sincronizarUsuarios();
    }, 1200);
  } catch (e) {
    msg.textContent = 'Error de conexión';
    msg.className = 'mensaje error';
  }
});

// ============================================================
// ELIMINAR VISITA (solo master)
// ============================================================
let visitaAEliminar = null;

function abrirModalEliminarVisita(r) {
  if (!SESION || SESION.rol !== 'master') {
    alert('Solo el usuario master puede eliminar visitas');
    return;
  }
  visitaAEliminar = r;
  const fecha = formatearFecha(r.fecha_hora);
  document.getElementById('eliminar-visita-info').innerHTML = `
    <p><strong>${r.apellido}, ${r.nombre}</strong></p>
    <p>DNI ${r.dni} · ${r.motivo}</p>
    <p>Ingresó: ${fecha} · Guardia: ${r.guardia}</p>
  `;
  document.getElementById('eliminar-visita-mensaje').textContent = '';
  abrirModal('modal-eliminar-visita');
}

document.getElementById('btn-confirmar-eliminar-visita').addEventListener('click', async () => {
  if (!visitaAEliminar || !SESION || SESION.rol !== 'master') return;
  const msg = document.getElementById('eliminar-visita-mensaje');
  if (!navigator.onLine) {
    msg.textContent = 'Necesitás conexión para eliminar';
    msg.className = 'mensaje error';
    return;
  }
  msg.textContent = 'Eliminando...';
  msg.className = 'mensaje';
  const idAEliminar = visitaAEliminar.id_registro;
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        token: CONFIG.TOKEN,
        accion: 'eliminarVisita',
        token_sesion: SESION.token_sesion,
        id_registro: idAEliminar
      })
    });
    const d = await r.json();
    if (!d.ok) {
      msg.textContent = d.error || 'Error';
      msg.className = 'mensaje error';
      return;
    }
    msg.textContent = 'Eliminada';
    msg.className = 'mensaje ok';

    // Borrar también de IndexedDB local
    try {
      const db = await abrirDB();
      const tx = db.transaction(ALMACEN_REGISTROS, 'readwrite');
      tx.objectStore(ALMACEN_REGISTROS).delete(idAEliminar);
    } catch (e) {}

    setTimeout(async () => {
      cerrarModal('modal-eliminar-visita');
      visitaAEliminar = null;
      if (SESION.rol === 'master' || SESION.rol === 'admin') await cargarHistorialAdmin(0, false);
      else await cargarHistorialGuardia(0, false);
    }, 800);
  } catch (e) {
    msg.textContent = 'Error de conexión';
    msg.className = 'mensaje error';
  }
});

function crearTarjetaPendiente(r) {
  const t = document.createElement('div');
  t.className = 'tarjeta-registro pendiente-dentro';
  const fecha = formatearFecha(r.fecha_hora);
  const esAdmin = SESION && (SESION.rol === 'admin' || SESION.rol === 'master');
  const esMaster = SESION && SESION.rol === 'master';
  const botonForzar = esAdmin
    ? `<button class="btn-forzar-retiro" data-id="${r.id_registro}" title="Cerrar visita sin confirmación (solo admin)">⚡ Forzar retiro</button>`
    : '';
  t.innerHTML = `
    <div class="linea1">
      <span>${r.apellido}, ${r.nombre}</span>
      <span class="etiqueta-dentro">DENTRO</span>
    </div>
    <div class="linea2">
      DNI ${r.dni} · ${r.motivo} · Ingresó: ${fecha}<br>
      Visita: ${r.visitado} · Empresa: ${r.empresa}<br>
      <strong>Guardia ingreso: ${r.guardia}</strong>
    </div>
    <div class="acciones-tarjeta-pendiente">
      ${botonForzar}
      <button class="btn-principal-chico btn-marcar-retiro" data-id="${r.id_registro}">Marcar retiro</button>
    </div>
  `;
  t.querySelector('.btn-marcar-retiro').addEventListener('click', () => abrirModalRetiro(r));
  const btnForzar = t.querySelector('.btn-forzar-retiro');
  if (btnForzar) {
    btnForzar.addEventListener('click', () => forzarRetiro(r));
  }
  return t;
}

// ============================================================
// ACTUALIZACIÓN AUTOMÁTICA DE PENDIENTES
// ============================================================
let ultimoConteoPendientes = 0;
let autoActualizacionActiva = false;
let intervalAutoActualizacion = null;

async function verificarNovedadesPendientes() {
  if (autoActualizacionActiva) return;
  if (!navigator.onLine || !SESION) return;

  autoActualizacionActiva = true;
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        token: CONFIG.TOKEN,
        accion: 'obtenerPendientes',
        token_sesion: SESION.token_sesion
      })
    });
    const d = await r.json();
    if (d.ok && d.pendientes) {
      const conteo = d.pendientes.length;

      // Si cambió el conteo y no es la primera vez
      if (ultimoConteoPendientes !== 0 && conteo !== ultimoConteoPendientes) {
        await actualizarBadgePendientes();

        // Si está en la pestaña Pendientes, recargar la lista
        if (document.getElementById('vista-pendientes').classList.contains('activa')) {
          await cargarPendientes();
        }

        // Avisar al usuario
        const diferencia = conteo - ultimoConteoPendientes;
        if (diferencia > 0) {
          mostrarMensaje('🔔 ' + diferencia + ' nueva(s) visita(s) pendiente(s)', 'ok');
        }
      }

      ultimoConteoPendientes = conteo;
    }
  } catch (e) {
    console.warn('Error en auto-actualización:', e);
  } finally {
    autoActualizacionActiva = false;
  }
}

function iniciarAutoActualizacion() {
  // Limpiar intervalo anterior si existe
  if (intervalAutoActualizacion) {
    clearInterval(intervalAutoActualizacion);
  }
  // Verificar cada 3 minutos
  intervalAutoActualizacion = setInterval(verificarNovedadesPendientes, 3 * 60 * 1000);
  // Primera verificación después de 30 segundos
  setTimeout(verificarNovedadesPendientes, 30 * 1000);
}

function detenerAutoActualizacion() {
  if (intervalAutoActualizacion) {
    clearInterval(intervalAutoActualizacion);
    intervalAutoActualizacion = null;
  }
  ultimoConteoPendientes = 0;
}

// SERVICE WORKER
// ============================================================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(() => console.log('SW registrado')).catch((e) => console.error(e));
}
// ============================================================
// FORZAR RETIRO (solo admin)
// ============================================================
async function forzarRetiro(registro) {
  if (!SESION || (SESION.rol !== 'admin' && SESION.rol !== 'master')) {
    alert('Solo administradores pueden forzar retiros');
    return;
  }

  const confirmar = confirm(
    '¿Forzar retiro de ' + registro.apellido + ', ' + registro.nombre + '?\n\n' +
    'DNI ' + registro.dni + ' · ' + registro.motivo + '\n\n' +
    'Esto cierra la visita inmediatamente, sin pedir operador.\n' +
    'Queda registrado como "FORZADO-ADMIN" para poder identificarlo.'
  );
  if (!confirmar) return;

  const datosRetiro = {
    fecha_hora_retiro: new Date().toISOString(),
    operador_retiro: 'FORZADO-ADMIN: ' + SESION.usuario,
    guardia_retiro: 'sistema'
  };

  // 1) Guardar local
  try {
    await marcarRetiroLocal(registro.id_registro, datosRetiro);
  } catch (e) {
    alert('Error al guardar localmente: ' + e.message);
    return;
  }

  // 2) Intentar subir al server
  let mensaje;
  if (navigator.onLine && SESION && !SESION.offline) {
    try {
      await enviarRetiroAlServidor({
        id_registro: registro.id_registro,
        ...datosRetiro
      });
      await marcarRetiroSincronizado(registro.id_registro);
      mensaje = 'Retiro forzado y sincronizado';
    } catch (e) {
      mensaje = 'Retiro forzado local (se sincronizará): ' + e.message;
    }
  } else {
    mensaje = 'Retiro forzado local (sin conexión)';
  }

  mostrarMensaje(mensaje, 'ok');
  await cargarPendientes();
  await actualizarBadgePendientes();
}
// ============================================================
// CERRAR TODAS LAS SESIONES (solo master)
// ============================================================
document.getElementById('btn-cerrar-sesiones').addEventListener('click', async () => {
  if (!SESION || SESION.rol !== 'master') {
    alert('Solo un master puede cerrar todas las sesiones');
    return;
  }
  if (!confirm('¿Cerrar TODAS las sesiones activas?\n\nTodos los usuarios (excepto vos) van a tener que loguearse de nuevo.')) return;
  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'cerrarTodasLasSesiones', token_sesion: SESION.token_sesion })
    });
    const d = await r.json();
    if (d.ok) {
      alert('✅ Se cerraron ' + d.cerradas + ' sesiones activas');
    } else {
      alert('Error: ' + d.error);
    }
  } catch (e) {
    alert('Error de conexión');
  }
});
// ============================================================
// PENDIENTES DE SYNC (para ver/eliminar registros que no se sincronizaron)
// ============================================================
async function obtenerPendientesDeSync() {
  try {
    const pendientes = await obtenerPendientes();
    return pendientes || [];
  } catch (e) {
    console.error('Error obteniendo pendientes de sync:', e);
    return [];
  }
}

async function eliminarPendienteDeSync(idRegistro) {
  try {
    const db = await abrirDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(ALMACEN_REGISTROS, 'readwrite');
      const store = tx.objectStore(ALMACEN_REGISTROS);
      const request = store.delete(idRegistro);
      request.onsuccess = () => resolve(true);
      request.onerror = (e) => reject(e.target.error);
    });
  } catch (e) {
    console.error('Error eliminando pendiente:', e);
    return false;
  }
}
async function mostrarPendientesDeSync() {
  if (!SESION || SESION.rol !== 'master') {
    alert('Solo el master puede ver los pendientes de sincronización');
    return;
  }

  mostrarSpinner('Cargando pendientes de sync...');
  const pendientes = await obtenerPendientesDeSync();
  ocultarSpinner();

  if (pendientes.length === 0) {
    alert('No hay registros pendientes de sincronización');
    return;
  }

  // Crear un modal o mostrar en consola
  // Por simplicidad, mostramos en un confirm con la lista
  let mensaje = 'Registros pendientes de sincronización (' + pendientes.length + '):\n\n';
  pendientes.forEach((r, i) => {
    mensaje += (i + 1) + '. DNI: ' + r.dni + ' · ' + r.apellido + ', ' + r.nombre + '\n';
    mensaje += '   Fecha: ' + formatearFecha(r.fecha_hora) + '\n';
    mensaje += '   ID: ' + r.id_registro + '\n\n';
  });
  mensaje += '¿Querés eliminar TODOS los pendientes? (No se puede deshacer)';

  if (confirm(mensaje)) {
    for (const r of pendientes) {
      await eliminarPendienteDeSync(r.id_registro);
    }
    alert('✅ Se eliminaron ' + pendientes.length + ' registros pendientes');
    await actualizarContador();
  }
}
// ============================================================
// BOTÓN "PENDIENTES DE SYNC"
// ============================================================
document.getElementById('btn-pendientes-sync').addEventListener('click', mostrarPendientesDeSync);

// ============================================================
// MANEJO GLOBAL DE SESIÓN EXPIRADA
// ============================================================
let _sesionExpiradaMostrada = false;

function manejarSesionExpirada() {
  if (!SESION) return;
  if (_sesionExpiradaMostrada) return;
  _sesionExpiradaMostrada = true;

  if (typeof detenerAutoActualizacion === 'function') {
    detenerAutoActualizacion();
  }

  borrarSesion();

  setTimeout(() => {
    mostrarLogin();
    if (loginMensaje) {
      loginMensaje.textContent = 'Tu sesión expiró o fue cerrada. Volvé a iniciar sesión.';
      loginMensaje.className = 'mensaje error';
    }
  }, 100);

  setTimeout(() => { _sesionExpiradaMostrada = false; }, 5000);
}

const _fetchOriginal = window.fetch;
window.fetch = async function(...args) {
  const response = await _fetchOriginal.apply(this, args);
  try {
    const clone = response.clone();
    const data = await clone.json();
    if (data && data.ok === false) {
      const error = (data.error || '').toLowerCase();
      if (error.includes('sesión inválida') ||
          error.includes('sesion invalida') ||
          error.includes('sesión expirada') ||
          error.includes('sesion expirada')) {
        manejarSesionExpirada();
      }
    }
  } catch (e) {
    // No es JSON, ignorar
  }
  return response;
};
// ============================================================
// CAPACIDAD DEL SERVIDOR
// ============================================================
async function actualizarCapacidad() {
  const bloque = document.getElementById('bloque-capacidad');
  if (!bloque) return;

  if (!SESION || SESION.rol !== 'master') {
    bloque.style.display = 'none';
    return;
  }
  bloque.style.display = 'block';

  try {
    const r = await fetch(CONFIG.URL_SERVIDOR, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ token: CONFIG.TOKEN, accion: 'obtenerCapacidad', token_sesion: SESION.token_sesion })
    });
    const d = await r.json();
    if (!d.ok) return;

    const barra = document.getElementById('barra-capacidad-llena');
    const texto = document.getElementById('capacidad-texto');
    const detalle = document.getElementById('capacidad-detalle');

    barra.style.width = d.porcentaje + '%';
    if (d.porcentaje > 70) barra.classList.add('alerta');
    else barra.classList.remove('alerta');

    texto.textContent = d.porcentaje + '% usado · ' + d.disponible.toLocaleString() + ' celdas disponibles';

    // Detalle por hoja (top 3)
    const top = d.detalle.sort((a, b) => b.celdas - a.celdas).slice(0, 3);
    detalle.textContent = 'Hojas más grandes: ' + top.map(h => h.nombre + ' (' + h.celdas.toLocaleString() + ')').join(' · ');
  } catch (e) {
    console.warn('Error cargando capacidad:', e);
  }
}
