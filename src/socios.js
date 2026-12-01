/* Socios-jugadores: reglas puras de la pestaña Jugadores → Socios (sin DOM).
   Los socios se dan de alta en la tienda («Hazte socio»); aquí solo se leen,
   se filtran y se les escribe. Códigos de disponibilidad: los del SQL
   (socio_slots() en tienda-mes-malgrat/supabase/socios-jugadores.sql). */
import { norm, waNumber } from "./ui.js";

export const NO_SOCIOS = "La base de socios aún no está activada: falta pegar socios-jugadores.sql en Supabase (lo hace Jordi).";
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

/* Botones de cada socio. Quien no quiere información (respondió BAJA o se
   opuso en la tienda): ni WhatsApp ni llamar, y ya está dado de baja. */
export function contactActions(s) {
  const phone = !!waNumber(s.phone);
  return { wa: !s.info_opt_out && phone, call: !s.info_opt_out && phone, baja: !s.info_opt_out };
}

/* Lista Robinson: antes de hacer publicidad o llamar, se consulta salvo que
   la persona haya dado su consentimiento expreso (LOPDGDD art. 23.4). Hoy el
   alta es con casilla de oposición, así que nadie lo tiene. Si Jordi pasa a
   una casilla de consentimiento sin marcar (CONSENTIMIENTO_EXPRESO en
   tienda-mes-malgrat/src/data/socios.js), cada socio traerá
   consentimiento_expreso = true y aquí dejará de pedirse la consulta. */
export const ROBINSON_NOTE = "Lista Robinson: antes de hacer publicidad o llamar a quien no ha dado su consentimiento expreso, hay que consultarla (LOPDGDD, art. 23.4).";
export const needsRobinson = (s) => s?.consentimiento_expreso !== true;

/* Teléfonos para una lista de difusión: solo quien recibe información y
   tiene un número válido, en formato internacional (+34…). */
export function broadcastPhones(list) {
  const phones = [];
  let noInfo = 0, noPhone = 0;
  for (const s of list) {
    if (s.info_opt_out) { noInfo++; continue; }
    const n = waNumber(s.phone);
    if (!n) { noPhone++; continue; }
    if (!phones.includes(`+${n}`)) phones.push(`+${n}`);
  }
  return { phones, noInfo, noPhone };
}
