// MODO DEMO: sin Supabase. Misma interfaz que supabase.js, datos solo en
// este navegador (localStorage), con unas reservas de ejemplo para ver la
// agenda llena. Imita las reglas de la base de datos (sin solapes, series
// todo o nada) para que la app se comporte igual.
import { addDays, at, today } from "../time.js";
import { NO_SOCIOS } from "../socios.js";

// Para probar la pestaña Socios como si faltara socios-jugadores.sql:
// localStorage.setItem("reservas-demo-sin-socios", "1") y recargar.
const noSociosSql = () => {
  try { return localStorage.getItem("reservas-demo-sin-socios") === "1"; } catch { return false; }
};
// Socios de ejemplo (inventados, solo en la demo).
const demoSocios = () => {
  const s = (first_name, last_name, phone, level, availability, extra = {}) => ({
    id: crypto.randomUUID(), first_name, last_name, full_name: `${first_name} ${last_name}`, phone, level, availability,
    info_opt_out: false, info_opt_out_at: null, info_opt_out_source: null, info_consent_at: new Date().toISOString(), socio_since: new Date().toISOString(), ...extra,
  });
  return [
    s("Juan", "Pérez", "600111222", "B", ["lun-tarde", "mie-tarde", "sab-manana"]),
    s("Marta", "Soler", "622333444", "A", ["mar-noche", "jue-noche", "dom-manana"]),
    s("Laura", "Gil", "611222333", "C", ["lun-manana", "mie-manana", "vie-manana"]),
    s("Pau", "Roca", "633444555", "B", ["vie-tarde", "vie-noche", "sab-mediodia"], { info_opt_out: true, info_opt_out_at: new Date().toISOString(), info_opt_out_source: "club" }),
    s("Toni", "Serra", "644555666", "A", ["lun-noche", "mar-noche", "mie-noche", "jue-noche", "vie-noche", "sab-noche", "dom-noche"]),
    s("Núria", "Vidal", "655666777", "C", ["sab-manana", "dom-manana"]),
    s("Àlex", "Martí", "666777888", "B", [], { info_opt_out: true, info_consent_at: null }), // nunca dio el permiso
  ];
};

const KEY = "reservas-demo-v1";
// Para probar la app como si faltara supabase/jugadores-reserva.sql:
// localStorage.setItem("reservas-demo-sin-jugadores", "1") y recargar.
const noPlayersSql = () => {
  try { return localStorage.getItem("reservas-demo-sin-jugadores") === "1"; } catch { return false; }
};
const MISSING = "Los jugadores aún no se pueden guardar: falta activarlos en la base de datos (lo hace Jordi).";
const overlap = (a, b) => a.court_id === b.court_id && new Date(a.starts_at) < new Date(b.ends_at) && new Date(b.starts_at) < new Date(a.ends_at);

function seed() {
  const t = today();
  const b = (day, court, h, dur, kind, name, phone, extra = {}) => ({
    id: crypto.randomUUID(), court_id: court, starts_at: at(day, h * 60), ends_at: at(day, h * 60 + dur), kind, name, phone: phone ?? null,
    notes: null, paid: false, series_id: null, player_id: null, cancelled_at: null, players: [], group_id: null, ...extra,
  });
  const serie = crypto.randomUUID();
  const juega = (name, phone) => ({ name, phone, player_id: null });
  const bookings = [
    b(t, 1, 9, 90, "partido", "Juan Pérez", "600111222", { paid: true, players: [juega("Juan Pérez", "600111222"), juega("Marta Soler", "622333444"), juega("Pau Roca", "633444555"), juega("Toni Serra", null)] }),
    b(t, 2, 10, 60, "clase", "Clase de Laura (iniciación)", "611222333"),
    b(t, 1, 17, 60, "escuela", "Escuela infantil", null, { series_id: serie }),
    b(t, 2, 17, 60, "escuela", "Escuela infantil", null, { series_id: serie }),
    b(t, 3, 18, 90, "snp", "SNP 2ª Masculino", null),
    b(t, 1, 19.5, 90, "partido", "Marta Soler", "622333444"),
    b(t, 3, 20, 120, "americana", "Americana de los jueves", null),
    b(addDays(t, 1), 2, 8, 60, "mantenimiento", "Limpieza de cristales", null),
    b(addDays(t, 1), 1, 19, 90, "partido", "Juan Pérez", "600111222"),
  ];
  // En la demo, unas las ha hecho Mily y otras Jordi.
  bookings.forEach((x, i) => Object.assign(x, { created_by: i % 3 === 0 ? "demo-jordi" : "demo", created_at: new Date().toISOString() }));
  const players = [
    { id: crypto.randomUUID(), name: "Juan Pérez", phone: "600111222" },
    { id: crypto.randomUUID(), name: "Marta Soler", phone: "622333444" },
    { id: crypto.randomUUID(), name: "Laura Gil", phone: "611222333" },
    { id: crypto.randomUUID(), name: "Pau Roca", phone: "633444555" },
  ];
  return { bookings, players };
}

function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) return s; } catch {}
  const s = seed();
  save(s);
  return s;
}
function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
const wait = (v) => new Promise((r) => setTimeout(() => r(v), 120));

export function createDemoBackend() {
  return {
    mode: "demo",
    async session() {
      return { user: { id: "demo", email: "mily@demo" }, profile: { id: "demo", email: "mily@demo", full_name: "Mily (demo)", role: "admin" } };
    },
    onAuthChange() {},
    async signIn() {},
    async signOut() {
      localStorage.removeItem(KEY);
      location.reload();
    },
    async resetPassword() {},

    async loadConfig() {
      const s = config();
      const all = [...s.courts].sort((a, b) => a.sort - b.sort);
      return wait({
        courts: all.filter((c) => c.active),
        offCourts: all.filter((c) => !c.active),
        settings: s.settings,
        staff: [{ id: "demo", full_name: "Mily (demo)", email: "mily@demo" }, { id: "demo-jordi", full_name: "Jordi (demo)", email: "jordi@demo" }],
        hasPlayers: !noPlayersSql(),
      });
    },
    async allCourts() {
      return wait(config().courts.sort((a, b) => a.sort - b.sort));
    },
    async saveCourt(id, patch) {
      const s = load();
      config(s);
      Object.assign(s.courts.find((c) => c.id === id), patch);
      save(s);
      return wait();
    },
    async saveSettings(map) {
      const s = load();
      config(s);
      Object.assign(s.settings, map);
      save(s);
      return wait();
    },
    async bookings(fromIso, toIso) {
      const s = load();
      // Sin el SQL de jugadores, las reservas llegan sin esas columnas (como en Supabase).
      const strip = noPlayersSql() ? ({ players, group_id, ...b }) => b : (b) => b;
      return wait(s.bookings.filter((b) => !b.cancelled_at && b.starts_at < toIso && b.ends_at > fromIso).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(strip));
    },
    async bookMany(items) {
      const s = load();
      const live = s.bookings.filter((b) => !b.cancelled_at);
      const conflicts = [];
      for (const it of items) {
        const other = live.find((b) => overlap(b, it));
        if (other) conflicts.push({ starts_at: it.starts_at, court_id: it.court_id, with: { id: other.id, name: other.name, kind: other.kind, starts_at: other.starts_at, ends_at: other.ends_at } });
      }
      if (conflicts.length) return wait({ ok: false, ids: [], conflicts });
      const ids = items.map((it) => {
        const id = crypto.randomUUID();
        s.bookings.push({ id, notes: null, paid: false, series_id: null, player_id: null, phone: null, ...it, cancelled_at: null, created_by: "demo", created_at: new Date().toISOString() });
        return id;
      });
      save(s);
      return wait({ ok: true, ids, conflicts: [] });
    },
    async saveBookingPlayers(ids, { players, group_id }) {
      if (noPlayersSql()) throw new Error(MISSING);
      const s = load();
      s.bookings.forEach((b) => {
        if (!ids.includes(b.id)) return;
        b.players = players;
        if (group_id !== undefined) b.group_id = group_id;
      });
      save(s);
      return wait();
    },
    async groupOf(b) {
      if (noPlayersSql() || !b.group_id) return [{ id: b.id, court_id: b.court_id }];
      return wait(load().bookings.filter((x) => x.group_id === b.group_id && !x.cancelled_at).map((x) => ({ id: x.id, court_id: x.court_id })));
    },
    async updateBooking(id, patch) {
      const s = load();
      const b = s.bookings.find((x) => x.id === id);
      const next = { ...b, ...patch };
      if (!next.cancelled_at && s.bookings.some((x) => x.id !== id && !x.cancelled_at && overlap(x, next))) throw new Error("Ese hueco ya está ocupado en esa pista.");
      Object.assign(b, patch);
      save(s);
      return wait();
    },
    async cancel(ids) {
      const s = load();
      s.bookings.forEach((b) => ids.includes(b.id) && (b.cancelled_at = new Date().toISOString()));
      save(s);
      return wait();
    },
    async restore(ids) {
      const s = load();
      for (const b of s.bookings.filter((x) => ids.includes(x.id))) {
        if (s.bookings.some((x) => x.id !== b.id && !x.cancelled_at && overlap(x, b))) throw new Error("No se puede deshacer: ese hueco ya se ha ocupado.");
        b.cancelled_at = null;
      }
      save(s);
      return wait();
    },
    async seriesFrom(seriesId, fromIso) {
      return load().bookings.filter((b) => b.series_id === seriesId && !b.cancelled_at && b.starts_at >= fromIso).map((b) => b.id);
    },
    async searchPlayers(q) {
      const t = q.trim().toLowerCase();
      if (t.length < 2) return [];
      return load().players.filter((p) => p.name.toLowerCase().includes(t) || (p.phone ?? "").includes(t)).slice(0, 6);
    },
    async ensurePlayer({ name, phone }) {
      const s = load();
      const found = phone && s.players.find((p) => p.phone === phone);
      if (found) return found.id;
      const p = { id: crypto.randomUUID(), name, phone: phone || null };
      s.players.push(p);
      save(s);
      return p.id;
    },
    async players() {
      return wait([...load().players].sort((a, b) => a.name.localeCompare(b.name, "es")));
    },
    async savePlayer(id, patch) {
      const s = load();
      if (patch.phone && s.players.some((p) => p.id !== id && p.phone === patch.phone)) throw new Error("Ya hay un jugador con ese teléfono.");
      if (id) Object.assign(s.players.find((p) => p.id === id), patch);
      else s.players.push({ id: (id = crypto.randomUUID()), ...patch });
      save(s);
      return wait(id);
    },
    async deletePlayer(id) {
      const s = load();
      s.players = s.players.filter((p) => p.id !== id);
      s.bookings.forEach((b) => b.player_id === id && (b.player_id = null));
      save(s);
      return wait();
    },
    async socios() {
      if (noSociosSql()) throw new Error(NO_SOCIOS);
      const s = load();
      // Demos guardadas antes del permiso (sin info_consent_at): se rehacen.
      if (!s.socios || !s.socios.every((x) => "info_consent_at" in x)) {
        s.socios = demoSocios();
        save(s);
      }
      return wait(s.socios.map((x) => ({ ...x })));
    },
    async setInfoOptOut(id, value) {
      const s = load();
      const x = s.socios?.find((y) => y.id === id);
      if (x && x.info_opt_out !== value) {
        // Como la base de datos: el club no puede dar el permiso por nadie;
        // solo deshacer su propia baja en los 10 minutos siguientes.
        const undo = x.info_opt_out_source === "club" && Date.now() - Date.parse(x.info_opt_out_at) < 10 * 60e3 && x.info_consent_at;
        if (!value && !undo) throw new Error("Solo el socio puede dar su permiso, desde Mi cuenta de la tienda");
        Object.assign(x, { info_opt_out: value, info_opt_out_at: new Date().toISOString(), info_opt_out_source: "club" });
      }
      save(s);
      return wait();
    },
    async playerBookings(player) {
      return wait(load().bookings.filter((b) => !b.cancelled_at && (b.player_id === player.id || (player.phone && b.phone === player.phone))).sort((a, b) => b.starts_at.localeCompare(a.starts_at)));
    },
  };
}

/* Pistas y ajustes de la demo (se guardan junto a las reservas). */
const DEFAULTS = () => ({
  courts: [1, 2, 3].map((id) => ({ id, name: `Pista ${id}`, sort: id, active: true })),
  settings: { open: "07:00", close: "22:30", slot_minutes: 30, club_name: "Padel Mes Malgrat", durations: { partido: 90, clase: 60, escuela: 60, snp: 90, americana: 120, torneo: 120, mantenimiento: 60 } },
});
function config(s = load()) {
  if (!s.courts || !s.settings) Object.assign(s, DEFAULTS());
  return s;
}
