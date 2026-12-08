// ===== Base de datos local con IndexedDB =====

const DB_NOMBRE = 'registro-visitas';
const DB_VERSION = 3; // subimos versión por los nuevos índices de retiro
const ALMACEN_REGISTROS = 'registros';
const ALMACEN_USUARIOS = 'usuarios';

let dbPromise = null;

function abrirDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NOMBRE, DB_VERSION);

    request.onupgradeneeded = (evento) => {
      const db = evento.target.result;

      if (!db.objectStoreNames.contains(ALMACEN_REGISTROS)) {
        const store = db.createObjectStore(ALMACEN_REGISTROS, { keyPath: 'id_registro' });
        store.createIndex('estado_sync', 'estado_sync', { unique: false });
        store.createIndex('guardia', 'guardia', { unique: false });
        store.createIndex('fecha_hora', 'fecha_hora', { unique: false });
        store.createIndex('estado_visita', 'estado_visita', { unique: false });
      } else {
        // Si ya existe la tabla (upgrade desde v2), agregamos el índice nuevo
        const tx = evento.target.transaction;
        const store = tx.objectStore(ALMACEN_REGISTROS);
        if (!store.indexNames.contains('estado_visita')) {
          store.createIndex('estado_visita', 'estado_visita', { unique: false });
        }
      }

      if (!db.objectStoreNames.contains(ALMACEN_USUARIOS)) {
        db.createObjectStore(ALMACEN_USUARIOS, { keyPath: 'usuario' });
      }
    };

    request.onsuccess = (evento) => resolve(evento.target.result);
    request.onerror = (evento) => reject(evento.target.error);
  });

  return dbPromise;
}

// ===== REGISTROS =====
async function guardarRegistro(registro) {
  // Aseguramos que los nuevos campos existan
  if (!registro.estado_visita) registro.estado_visita = 'dentro';
  if (!registro.fecha_hora_retiro) registro.fecha_hora_retiro = '';
  if (!registro.operador_retiro) registro.operador_retiro = '';
  if (!registro.guardia_retiro) registro.guardia_retiro = '';

  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readwrite');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const request = store.add(registro);
    request.onsuccess = () => resolve(registro);
    request.onerror = (evento) => reject(evento.target.error);
  });
}

async function obtenerRegistros() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readonly');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const request = store.getAll();
    request.onsuccess = () => {
      const registros = request.result || [];
      registros.sort((a, b) => (a.fecha_hora < b.fecha_hora ? 1 : -1));
      resolve(registros);
    };
    request.onerror = (evento) => reject(evento.target.error);
  });
}

async function obtenerPendientes() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readonly');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const index = store.index('estado_sync');
    const request = index.getAll('pendiente');
    request.onsuccess = () => {
      const registros = request.result || [];
      registros.sort((a, b) => (a.fecha_hora > b.fecha_hora ? 1 : -1));
      resolve(registros);
    };
    request.onerror = (evento) => reject(evento.target.error);
  });
}

async function contarPendientes() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readonly');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const index = store.index('estado_sync');
    const request = index.count('pendiente');
    request.onsuccess = () => resolve(request.result);
    request.onerror = (evento) => reject(evento.target.error);
  });
}

async function marcarSincronizado(idRegistro) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readwrite');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const getRequest = store.get(idRegistro);
    getRequest.onsuccess = () => {
      const registro = getRequest.result;
      if (!registro) {
        reject(new Error('Registro no encontrado: ' + idRegistro));
        return;
      }
      registro.estado_sync = 'sincronizado';
      const putRequest = store.put(registro);
      putRequest.onsuccess = () => resolve(registro);
      putRequest.onerror = (evento) => reject(evento.target.error);
    };
    getRequest.onerror = (evento) => reject(evento.target.error);
  });
}

// ===== RETIROS =====
// Marca un registro como retirado en la base local.
// Si estaba sincronizado, lo pasa a 'pendiente_retiro' para subirlo al server.
async function marcarRetiroLocal(idRegistro, datosRetiro) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readwrite');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const getRequest = store.get(idRegistro);
    getRequest.onsuccess = () => {
      const registro = getRequest.result;

      // Si NO existe en local, creamos uno mínimo con los datos que tenemos
      // (no hace falta que tenga todos los campos, porque el server ya lo tiene)
      const base = registro || {
        id_registro: idRegistro,
        estado_sync: 'pendiente_retiro'
      };

      base.estado_visita = 'retirado';
      base.fecha_hora_retiro = datosRetiro.fecha_hora_retiro || new Date().toISOString();
      base.operador_retiro = datosRetiro.operador_retiro || '';
      base.guardia_retiro = datosRetiro.guardia_retiro || '';

      // Si existía y estaba sincronizado, pasa a 'pendiente_retiro'
      // Si no existía, ya lo dejamos como 'pendiente_retiro'
      if (registro && registro.estado_sync === 'sincronizado') {
        base.estado_sync = 'pendiente_retiro';
      }

      const putRequest = store.put(base);
      putRequest.onsuccess = () => resolve(base);
      putRequest.onerror = (evento) => reject(evento.target.error);
    };
    getRequest.onerror = (evento) => reject(evento.target.error);
  });
}

async function obtenerRetirosPendientes() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readonly');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const index = store.index('estado_sync');
    const request = index.getAll('pendiente_retiro');
    request.onsuccess = () => {
      const registros = request.result || [];
      registros.sort((a, b) => (a.fecha_hora_retiro > b.fecha_hora_retiro ? 1 : -1));
      resolve(registros);
    };
    request.onerror = (evento) => reject(evento.target.error);
  });
}

async function marcarRetiroSincronizado(idRegistro) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readwrite');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const getRequest = store.get(idRegistro);
    getRequest.onsuccess = () => {
      const registro = getRequest.result;
      if (!registro) {
        reject(new Error('Registro no encontrado: ' + idRegistro));
        return;
      }
      registro.estado_sync = 'sincronizado';
      const putRequest = store.put(registro);
      putRequest.onsuccess = () => resolve(registro);
      putRequest.onerror = (evento) => reject(evento.target.error);
    };
    getRequest.onerror = (evento) => reject(evento.target.error);
  });
}

// Devuelve todos los registros locales con estado_visita === 'dentro' (para offline)
async function obtenerPendientesLocales() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readonly');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const index = store.index('estado_visita');
    const request = index.getAll('dentro');
    request.onsuccess = () => {
      const registros = request.result || [];
      registros.sort((a, b) => (a.fecha_hora < b.fecha_hora ? 1 : -1));
      resolve(registros);
    };
    request.onerror = (evento) => reject(evento.target.error);
  });
}

// ===== USUARIOS (copia local) =====
async function guardarUsuarios(usuarios) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_USUARIOS, 'readwrite');
    const store = tx.objectStore(ALMACEN_USUARIOS);
    store.clear();
    usuarios.forEach((u) => store.put(u));
    tx.oncomplete = () => resolve(usuarios.length);
    tx.onerror = (evento) => reject(evento.target.error);
  });
}

async function obtenerUsuarioLocal(usuario) {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_USUARIOS, 'readonly');
    const store = tx.objectStore(ALMACEN_USUARIOS);
    const request = store.get(usuario);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = (evento) => reject(evento.target.error);
  });
}

async function contarUsuariosLocales() {
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_USUARIOS, 'readonly');
    const store = tx.objectStore(ALMACEN_USUARIOS);
    const request = store.count();
    request.onsuccess = () => resolve(request.result);
    request.onerror = (evento) => reject(evento.target.error);
  });
}
async function buscarPorDni(dni) {
  if (!dni) return [];
  const db = await abrirDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALMACEN_REGISTROS, 'readonly');
    const store = tx.objectStore(ALMACEN_REGISTROS);
    const request = store.getAll();
    request.onsuccess = () => {
      const todos = request.result || [];
      const coincidencias = todos.filter((r) => String(r.dni) === String(dni));
      // Ordenar por fecha descendente (el más reciente primero)
      coincidencias.sort((a, b) => (a.fecha_hora < b.fecha_hora ? 1 : -1));
      resolve(coincidencias);
    };
    request.onerror = (evento) => reject(evento.target.error);
  });
}
