// Conversaciones guardadas en este móvil (IndexedDB: localStorage se queda corto con las fotos).

const BD = "p15";
const TIENDA = "conversaciones";
let promesa = null;

function abrir() {
  promesa ||= new Promise((ok, mal) => {
    const r = indexedDB.open(BD, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(TIENDA, { keyPath: "id" }).createIndex("actualizada", "actualizada");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => {
      promesa = null;
      mal(r.error);
    };
  });
  return promesa;
}

async function operar(modo, accion) {
  const bd = await abrir();
  return new Promise((ok, mal) => {
    const tx = bd.transaction(TIENDA, modo);
    const r = accion(tx.objectStore(TIENDA));
    tx.oncomplete = () => ok(r?.result);
    tx.onerror = tx.onabort = () => mal(tx.error || new Error("no se pudo guardar"));
  });
}

export const guardarConversacion = (c) => operar("readwrite", (t) => t.put(c));
export const leerConversacion = (id) => operar("readonly", (t) => t.get(id));
export const borrarConversacion = (id) => operar("readwrite", (t) => t.delete(id));

/** Lista [{id, titulo, actualizada}], la más reciente primero. */
export async function listarConversaciones(maximo = Infinity) {
  const bd = await abrir();
  return new Promise((ok, mal) => {
    const lista = [];
    const r = bd.transaction(TIENDA).objectStore(TIENDA).index("actualizada").openCursor(null, "prev");
    r.onsuccess = () => {
      const c = r.result;
      if (!c || lista.length >= maximo) return ok(lista);
      lista.push({ id: c.value.id, titulo: c.value.titulo, actualizada: c.value.actualizada });
      c.continue();
    };
    r.onerror = () => mal(r.error);
  });
}
