import { api } from "../data/index.js";
import { $, esc, icon, initials, toast, waLink, waNumber } from "../ui.js";
import {
  DAYS, DEFAULT_TEMPLATE, LEVELS, NO_SOCIOS, ROBINSON_NOTE, SLOTS,
  availabilityText, broadcastPhones, contactActions, fillTemplate, filterSocios, needsRobinson, socioName, sortSocios,
} from "../socios.js";

const TPL_KEY = "reservas-socios-plantilla";
const STORE_SIGNUP = "https://tienda-padel-mes-malgrat.padelmesmalgrat.workers.dev/#/socio";
// Los filtros se recuerdan al ir y volver de otra pantalla.
const state = { levels: [], day: "", slot: "", q: "" };
const getTpl = () => { try { return localStorage.getItem(TPL_KEY) || DEFAULT_TEMPLATE; } catch { return DEFAULT_TEMPLATE; } };
const setTpl = (v) => { try { v === DEFAULT_TEMPLATE ? localStorage.removeItem(TPL_KEY) : localStorage.setItem(TPL_KEY, v); } catch {} };

/* Selector de la pestaña Jugadores: Socios (de la tienda) | Agenda (de reservas). */
export const jugadoresTabs = (cur) => `
  <nav class="subtabs" aria-label="Jugadores">
    <a href="#/jugadores" ${cur === "socios" ? 'aria-current="page"' : ""}>Socios</a>
    <a href="#/jugadores/agenda" ${cur === "agenda" ? 'aria-current="page"' : ""}>Agenda</a>
  </nav>`;

/* Socios: lista con filtros, WhatsApp, llamar, copiar teléfonos y dar de baja. */
export async function renderSocios(view) {
  document.title = "Socios · Reservas Padel Mes Malgrat";
  const chip = (group, value, label, aria) =>
    `<button type="button" class="chip" data-${group}="${value}" ${aria ? `aria-label="${esc(aria)}"` : ""}>${esc(label)}</button>`;
  view.innerHTML = `
  <section class="page" aria-labelledby="soTitle">
    <div class="page-head"><h1 class="page-title" id="soTitle">Jugadores</h1></div>
    ${jugadoresTabs("socios")}
    <label class="search"><span class="sr">Buscar socio</span>
      <input type="search" id="soSearch" placeholder="Buscar por nombre o teléfono…" autocomplete="off" />
    </label>
    <div class="filters">
      <div class="filter-row" role="group" aria-label="Nivel"><span class="filter-label" aria-hidden="true">Nivel</span><div class="filter-chips levels">${LEVELS.map((l) => chip("level", l, l, `Nivel ${l}`)).join("")}</div></div>
      <div class="filter-row" role="group" aria-label="Día"><span class="filter-label" aria-hidden="true">Día</span><div class="filter-chips days">${DAYS.map((d) => chip("day", d.id, d.chip, d.long)).join("")}</div></div>
      <div class="filter-row" role="group" aria-label="Franja"><span class="filter-label" aria-hidden="true">Franja</span><div class="filter-chips slots">${SLOTS.map((s) => chip("slot", s.id, s.label)).join("")}</div></div>
    </div>
    <div class="so-bar"><p class="muted small" id="soCount" aria-live="polite"></p><button type="button" class="link-btn" id="soClear" hidden>Quitar filtros</button></div>
    <details class="so-msg">
      <summary>${icon("chat")} Mensaje de WhatsApp</summary>
      <label class="field">Se cambia {nombre} por el nombre de cada socio
        <textarea id="soTpl" rows="4"></textarea></label>
      <p class="muted small">Si quitas la frase de BAJA, la app la vuelve a poner al final: cada mensaje tiene que ofrecer darse de baja.</p>
      <div class="row"><button type="button" class="btn btn-small" id="soReset">Restaurar mensaje</button></div>
      <p class="muted small">Al llamar: di que llamas del Padel Mes Malgrat y para qué, y que puede pedir no recibir más llamadas.</p>
    </details>
    <p class="so-robinson small" id="soRobinson" role="note">${esc(ROBINSON_NOTE)}</p>
    <button type="button" class="btn btn-block" id="soCopy">${icon("copy")} <span>Copiar teléfonos</span></button>
    <ul class="solist" id="solist"><li class="empty">Cargando socios…</li></ul>
  </section>`;

  let all = [];
  let failed = "";
  const list = $("#solist", view);
  const tplBox = $("#soTpl", view);
  tplBox.value = getTpl();

  const paint = () => {
    view.querySelectorAll("[data-level]").forEach((b) => b.setAttribute("aria-pressed", String(state.levels.includes(b.dataset.level))));
    view.querySelectorAll("[data-day]").forEach((b) => b.setAttribute("aria-pressed", String(state.day === b.dataset.day)));
    view.querySelectorAll("[data-slot]").forEach((b) => b.setAttribute("aria-pressed", String(state.slot === b.dataset.slot)));
    const filtering = state.levels.length || state.day || state.slot || state.q;
    $("#soClear", view).hidden = !filtering;
    const shown = sortSocios(filterSocios(all, state));
    const out = shown.filter((s) => s.info_opt_out).length;
    const { phones } = broadcastPhones(shown);
    $("#soCount", view).textContent = failed ? "" : `${shown.length} de ${all.length} ${all.length === 1 ? "socio" : "socios"}${out ? ` · ${out} no ${out === 1 ? "quiere" : "quieren"} información` : ""}`;
    const copy = $("#soCopy", view);
    copy.querySelector("span").textContent = `Copiar teléfonos (${phones.length})`;
    copy.disabled = !phones.length;
    // Se ve mientras haya en la lista alguien sin consentimiento expreso (hoy, todos).
    $("#soRobinson", view).hidden = !failed && !!all.length && !shown.some(needsRobinson);
    if (failed) return void (list.innerHTML = `<li class="empty">${esc(failed)}</li>`);
    if (!all.length) return void (list.innerHTML = `<li class="empty">Aún no hay socios. Se dan de alta en la tienda, en «Hazte socio»: <a href="${STORE_SIGNUP}" target="_blank" rel="noopener">abrir el alta</a>.</li>`);
    list.innerHTML = shown.length ? shown.map(card).join("") : `<li class="empty">Nadie coincide con estos filtros.</li>`;
  };

  const card = (s) => {
    const name = socioName(s);
    const n = waNumber(s.phone);
    const can = contactActions(s); // quien no quiere información: ni WhatsApp ni llamar
    const wa = can.wa ? waLink(s.phone, fillTemplate(tplBox.value, s)) : null;
    const since = s.info_opt_out_at ? ` desde el ${new Date(s.info_opt_out_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}` : "";
    return `<li class="socio${s.info_opt_out ? " is-out" : ""}" data-id="${esc(s.id)}">
      <div class="socio-top">
        <span class="avatar" aria-hidden="true">${esc(initials(name))}</span>
        <span class="socio-main"><strong>${esc(name)}</strong><span>${esc(s.phone || "Sin teléfono")}</span></span>
        <span class="lvl" ${s.level ? `aria-label="Nivel ${s.level}"` : 'aria-label="Sin nivel"'}>${s.level ? esc(s.level) : "–"}</span>
      </div>
      <p class="socio-av">${esc(availabilityText(s.availability))}</p>
      ${s.info_opt_out ? `<p class="socio-out">No quiere información${since}: ni WhatsApp ni llamadas de partidos.</p>` : ""}
      <div class="socio-actions">
        ${wa ? `<a class="btn btn-small btn-wa" href="${esc(wa)}" target="_blank" rel="noopener">${icon("chat")} WhatsApp</a>` : ""}
        ${can.call ? `<a class="btn btn-small" href="tel:+${n}">${icon("phone")} Llamar</a>` : ""}
        ${can.baja ? `<button type="button" class="btn btn-small btn-ghost-danger" data-baja="${esc(s.id)}">Dar de baja</button>` : ""}
      </div>
    </li>`;
  };

  const load = async () => {
    try {
      all = await api.socios();
      failed = "";
    } catch (e) {
      failed = e.message === NO_SOCIOS ? NO_SOCIOS : `No se han podido cargar los socios: ${e.message}`;
      all = [];
    }
    paint();
  };

  // Filtros
  $("#soSearch", view).value = state.q;
  $("#soSearch", view).addEventListener("input", (e) => { state.q = e.target.value; paint(); });
  view.querySelector(".filters").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.level) state.levels = state.levels.includes(b.dataset.level) ? state.levels.filter((l) => l !== b.dataset.level) : [...state.levels, b.dataset.level];
    if (b.dataset.day) state.day = state.day === b.dataset.day ? "" : b.dataset.day;
    if (b.dataset.slot) state.slot = state.slot === b.dataset.slot ? "" : b.dataset.slot;
    paint();
  });
  $("#soClear", view).addEventListener("click", () => {
    Object.assign(state, { levels: [], day: "", slot: "", q: "" });
    $("#soSearch", view).value = "";
    paint();
  });

  // Mensaje
  let t;
  tplBox.addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(() => { setTpl(tplBox.value); paint(); }, 250);
  });
  $("#soReset", view).addEventListener("click", () => {
    tplBox.value = DEFAULT_TEMPLATE;
    setTpl(DEFAULT_TEMPLATE);
    paint();
    toast("Mensaje restaurado");
  });

  // Copiar teléfonos (lista de difusión): sin quien no quiere información.
  $("#soCopy", view).addEventListener("click", async () => {
    const { phones, noInfo, noPhone } = broadcastPhones(sortSocios(filterSocios(all, state)));
    const text = phones.join("\n");
    let done = false;
    try {
      await navigator.clipboard.writeText(text);
      done = true;
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      try { done = document.execCommand("copy"); } catch {}
      ta.remove();
    }
    const skipped = [noInfo ? `${noInfo} sin permiso` : "", noPhone ? `${noPhone} sin teléfono válido` : ""].filter(Boolean).join(" y ");
    if (done) toast(`${phones.length} ${phones.length === 1 ? "teléfono copiado" : "teléfonos copiados"}${skipped ? ` (no se copian ${skipped})` : ""}`, { ms: 4500 });
    else toast("No se ha podido copiar. Inténtalo otra vez.", { kind: "error" });
  });

  // Dar de baja (respondió BAJA): dos toques, y se puede deshacer al momento.
  list.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-baja]");
    if (!b) return;
    if (b.dataset.sure !== "1") {
      b.dataset.sure = "1";
      b.textContent = "Pulsa otra vez para dar de baja";
      return;
    }
    const s = all.find((x) => x.id === b.dataset.baja);
    b.disabled = true;
    try {
      await api.setInfoOptOut(s.id, true);
      Object.assign(s, { info_opt_out: true, info_opt_out_at: new Date().toISOString(), info_opt_out_source: "club" });
      paint();
      toast(`${socioName(s)} ya no recibirá información`, {
        action: "Deshacer",
        onAction: async () => {
          try {
            await api.setInfoOptOut(s.id, false);
            Object.assign(s, { info_opt_out: false, info_opt_out_at: null, info_opt_out_source: null });
            paint();
          } catch (err) {
            toast(err.message, { kind: "error" });
          }
        },
      });
    } catch (err) {
      b.disabled = false;
      toast(err.message, { kind: "error" });
    }
  });

  paint();
  await load();
}
