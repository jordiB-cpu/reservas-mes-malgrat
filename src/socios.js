/* Socios-jugadores: reglas puras de la pestaña Jugadores → Socios (sin DOM).
   Los socios se dan de alta en la tienda («Hazte socio»); aquí solo se leen,
   se filtran y se les escribe. Códigos de disponibilidad: los del SQL
   (socio_slots() en tienda-mes-malgrat/supabase/socios-jugadores.sql). */
import { norm, waNumber } from "./ui.js";

export const NO_SOCIOS = "La base de socios aún no está activada: falta pegar socios-jugadores.sql en Supabase (lo hace Jordi).";
export const NO_CONSENT = "Falta activar el permiso de los socios: pegar socios-consentimiento.sql en Supabase (lo hace Jordi).";
export const LEVELS = ["A", "B", "C"]; // A es el mejor
export const DAYS = [
  { id: "lun", chip: "L", label: "Lun", long: "lunes" },
  { id: "mar", chip: "M", label: "Mar", long: "martes" },
  { id: "mie", chip: "X", label: "Mié", long: "miércoles" },
  { id: "jue", chip: "J", label: "Jue", long: "jueves" },
  { id: "vie", chip: "V", label: "Vie", long: "viernes" },
  { id: "sab", chip: "S", label: "Sáb", long: "sábado" },
  { id: "dom", chip: "D", label: "Dom", long: "domingo" },
];
export const SLOTS = [
  { id: "manana", label: "Mañana" },
  { id: "mediodia", label: "Mediodía" },
  { id: "tarde", label: "Tarde" },
  { id: "noche", label: "Noche" },
];

const BAJA = "Si no quieres recibir más información, responde BAJA";
export const DEFAULT_TEMPLATE = `Hola {nombre}, hay partido abierto en el Padel Mes Malgrat… ${BAJA}`;

export const socioName = (s) => [s.first_name, s.last_name].filter((x) => String(x ?? "").trim()).join(" ").trim() || String(s.full_name ?? "").trim() || "Sin nombre";
export const firstName = (s) => String(s.first_name ?? "").trim() || socioName(s).split(/\s+/)[0];
export const sortSocios = (list) => [...list].sort((a, b) => socioName(a).localeCompare(socioName(b), "es"));

/* «Lun: tarde y noche · Sáb: mañana» */
const joinY = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}`);
export function availabilityText(av) {
  const set = new Set(av ?? []);
  if (!set.size) return "Sin disponibilidad indicada";
  const byDay = DAYS.map((d) => SLOTS.filter((s) => set.has(`${d.id}-${s.id}`)));
  const same = byDay.every((sl) => sl.length && sl.map((s) => s.id).join() === byDay[0].map((s) => s.id).join());
  const words = (sl) => (sl.length === SLOTS.length ? "todo el día" : joinY(sl.map((s) => s.label.toLowerCase())));
  if (same) return `Todos los días: ${words(byDay[0])}`;
  return DAYS.map((d, i) => (byDay[i].length ? `${d.label}: ${words(byDay[i])}` : null)).filter(Boolean).join(" · ");
}

/* Filtros: niveles (varios), un día y una franja (o ninguno), y texto. */
export function filterSocios(list, { levels = [], day = "", slot = "", q = "" } = {}) {
  const t = norm(q);
  return list.filter((s) => {
    if (levels.length && !levels.includes(s.level)) return false;
    const av = s.availability ?? [];
    if (day && slot && !av.includes(`${day}-${slot}`)) return false;
    if (day && !slot && !av.some((c) => c.startsWith(`${day}-`))) return false;
    if (slot && !day && !av.some((c) => c.endsWith(`-${slot}`))) return false;
    if (t && !norm(`${socioName(s)} ${s.full_name ?? ""} ${s.phone ?? ""}`).includes(t)) return false;
    return true;
  });
}

/* Cada mensaje tiene que ofrecer la baja (LSSI art. 21.2): si alguien la
   borra de la plantilla, se vuelve a poner al final. */
export function ensureBaja(text) {
  const t = String(text ?? "").trim();
  if (/\bBAJA\b/.test(t)) return t;
  return t ? `${t}\n\n${BAJA}` : BAJA;
}
export const fillTemplate = (tpl, s) => ensureBaja(String(tpl ?? "").replaceAll("{nombre}", firstName(s)));

/* Permiso para recibir información (decisión de Jordi, 01/12/2026): el socio
   marca «Quiero recibir…» en la tienda (sin marcar de serie) o lo enciende
   en Mi cuenta. Con permiso = tiene fecha de permiso y no lo ha quitado.
   Una cuenta de antes sin fecha de permiso cuenta como «sin permiso». */
export const hasPermission = (s) => !s?.info_opt_out && !!s?.info_consent_at;
export const PERMISO_NOTE = "Solo aparecen con WhatsApp los socios que han dado su permiso.";
export function permissionText(s) {
  if (hasPermission(s)) return "";
  if (s.info_consent_at && s.info_opt_out_at) {
    return `Quitó su permiso el ${new Date(s.info_opt_out_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}: ni WhatsApp ni llamadas.`;
  }
  return "Sin permiso: no ha dado su permiso para WhatsApp ni llamadas.";
}

/* Botones de cada socio: WhatsApp y llamar solo con permiso; «Dar de baja»
   (respondió BAJA) solo si hay un permiso que quitar. */
export function contactActions(s) {
  const ok = hasPermission(s);
  const phone = !!waNumber(s.phone);
  return { wa: ok && phone, call: ok && phone, baja: ok };
}

/* Teléfonos para una lista de difusión: solo quien dio permiso y tiene un
   número válido, en formato internacional (+34…). noInfo = sin permiso. */
export function broadcastPhones(list) {
  const phones = [];
  let noInfo = 0, noPhone = 0;
  for (const s of list) {
    if (!hasPermission(s)) { noInfo++; continue; }
    const n = waNumber(s.phone);
    if (!n) { noPhone++; continue; }
    if (!phones.includes(`+${n}`)) phones.push(`+${n}`);
  }
  return { phones, noInfo, noPhone };
}
