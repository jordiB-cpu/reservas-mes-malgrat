// Prueba de Jugadores → Socios en la app de reservas (modo demo), por CDP.
// Con la app en modo demo (npm.cmd run dev:demo, puerto 5184), en otra ventana:
//   node tests/recorrido-socios.mjs http://localhost:5184 <carpeta de capturas>
// Usa un Chrome sin ventana con un perfil nuevo: no toca tus datos ni Supabase.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [BASE = "http://localhost:5184", OUT = "."] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const prof = mkdtempSync(join(tmpdir(), "socios-r-"));
const ch = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=9342", `--user-data-dir=${prof}`, "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 40; i++) { try { const l = await (await fetch("http://127.0.0.1:9342/json/list")).json(); const p = l.find((t) => t.type === "page"); if (p) { ws = p.webSocketDebuggerUrl; break; } } catch {} await sleep(250); }
const sock = new WebSocket(ws);
await new Promise((r) => (sock.onopen = r));
let id = 0; const pend = {};
sock.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend[m.id]) { pend[m.id](m); delete pend[m.id]; } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; sock.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => {
  const m = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (m.result?.exceptionDetails) throw new Error("JS: " + JSON.stringify(m.result.exceptionDetails.exception?.description ?? m.result.exceptionDetails.text));
  return m.result?.result?.value;
};
let failed = 0, passed = 0;
const check = (cond, label, extra = "") => { if (cond) { passed++; console.log("OK  ", label); } else { failed++; console.log("FAIL", label, extra); } };
const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
const go = async (url, ms = 1200) => { await send("Page.navigate", { url }); await sleep(ms); };
const reload = async (ms = 1500) => { await send("Page.reload"); await sleep(ms); };
const shot = async (name, full = true) => {
  const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 82, captureBeyondViewport: full });
  writeFileSync(join(OUT, name), Buffer.from(r.result.data, "base64"));
};
const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
const toasts = () => ev(`[...document.querySelectorAll("#toasts .toast")].map(t => t.textContent.trim()).join(" | ")`);
const names = () => ev(`[...document.querySelectorAll(".socio .socio-main strong")].map(e => e.textContent)`);
const cardOf = (name) => `[...document.querySelectorAll(".socio")].find(li => li.querySelector("strong").textContent === ${JSON.stringify(name)})`;

await send("Page.enable");
await send("Emulation.setFocusEmulationEnabled", { enabled: true });
await send("Browser.grantPermissions", { origin: BASE, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
await size(375, 812);
await go(`${BASE}/#/jugadores`);
await ev(`localStorage.clear()`);
await reload(1800);

check(await ev(`!document.getElementById("demoBanner").hidden`), "modo demo (no toca Supabase)");
check(await ev(`document.querySelector('.subtabs a[aria-current="page"]')?.textContent === "Socios"`), "Jugadores abre Socios");
check(await ev(`document.querySelector('#tabs a[aria-current="page"]')?.textContent.includes("Jugadores")`), "pestaña de abajo: Jugadores");
const all = await names();
check(all.length === 7 && all[0] === "Àlex Martí" && all[6] === "Toni Serra", "7 socios en orden alfabético", JSON.stringify(all));
check((await ev(`document.getElementById("soCount").textContent`)) === "7 de 7 socios · 2 sin permiso", "recuento con quien no ha dado (o ha quitado) su permiso");
check((await ev(`document.documentElement.scrollWidth`)) <= 375, "sin scroll lateral a 375 px");
const chips = await ev(`[...document.querySelectorAll(".filters .chip")].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })`);
check(chips.length === 14 && chips.every(([w, h]) => h >= 44 && w >= 40), `14 chips de filtro de 44 px de alto (el más estrecho ${Math.min(...chips.map((c) => c[0]))} px)`);

// Quien no quiere información
const pau = await ev(`(() => { const li = ${cardOf("Pau Roca")}; return { out: li.classList.contains("is-out"), wa: !!li.querySelector(".btn-wa"), baja: !!li.querySelector("[data-baja]"), tel: li.querySelector('a[href^="tel:"]')?.getAttribute("href"), txt: li.querySelector(".socio-out")?.textContent }; })()`);
check(pau.out && !pau.wa && !pau.tel && !pau.baja && /^Quitó su permiso el /.test(pau.txt ?? ""), "Pau (quitó el permiso): marcado, sin WhatsApp, sin llamar y sin «Dar de baja»", JSON.stringify(pau));
const alex = await ev(`(() => { const li = ${cardOf("Àlex Martí")}; return { wa: !!li.querySelector(".btn-wa"), tel: !!li.querySelector('a[href^="tel:"]'), txt: li.querySelector(".socio-out")?.textContent }; })()`);
check(!alex.wa && !alex.tel && /^Sin permiso/.test(alex.txt ?? ""), "Àlex (nunca dio el permiso): «Sin permiso», sin WhatsApp ni llamar", JSON.stringify(alex));
check((await ev(`document.getElementById("soNote").textContent`)) === "Solo aparecen con WhatsApp los socios que han dado su permiso." && !(await ev(`/Robinson/.test(document.body.textContent)`)), "aviso del permiso junto al mensaje (ya sin la Lista Robinson)");

// WhatsApp y llamar
const laura = await ev(`(() => { const li = ${cardOf("Laura Gil")}; return { wa: li.querySelector(".btn-wa")?.href, tel: li.querySelector('a[href^="tel:"]')?.getAttribute("href"), av: li.querySelector(".socio-av").textContent, lvl: li.querySelector(".lvl").textContent }; })()`);
const waText = decodeURIComponent((laura.wa ?? "").split("text=")[1] ?? "");
check((laura.wa ?? "").startsWith("https://wa.me/34611222333?text=") && waText === "Hola Laura, hay partido abierto en el Padel Mes Malgrat… Si no quieres recibir más información, responde BAJA", "WhatsApp: número internacional y plantilla con el nombre", laura.wa);
check(laura.tel === "tel:+34611222333", "botón de llamar (tel:)");
check(laura.av === "Lun: mañana · Mié: mañana · Vie: mañana" && laura.lvl === "C", "nivel y disponibilidad en texto llano", laura.av);

// Filtros
await click('[data-level="A"]');
check(JSON.stringify(await names()) === JSON.stringify(["Marta Soler", "Toni Serra"]), "filtro nivel A");
await click('[data-day="lun"]');
await click('[data-slot="noche"]');
check(JSON.stringify(await names()) === JSON.stringify(["Toni Serra"]), "nivel A + lunes + noche");
await shot("reservas-socios-filtros-375.jpg", false);
await click("#soClear");
await ev(`(() => { const i = document.getElementById("soSearch"); i.value = "nuria"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
check(JSON.stringify(await names()) === JSON.stringify(["Núria Vidal"]), "buscador sin tildes");
await click("#soClear");
await click('[data-day="sab"]');
check((await ev(`document.querySelector("#soCopy span").textContent`)) === "Copiar teléfonos (3)", "«Copiar teléfonos» cuenta la lista filtrada sin quien no quiere (sábado: Juan, Núria y Toni; Pau no)");

// Copiar teléfonos
await click("#soCopy");
await sleep(400);
const clip = await ev(`navigator.clipboard.readText().catch(e => "ERR " + e.message)`);
check(clip.replace(/\r\n/g, "\n") === "+34600111222\n+34655666777\n+34644555666", "copia los teléfonos en formato internacional, uno por línea", JSON.stringify(clip));
check((await toasts()).includes("3 teléfonos copiados (no se copian 1 sin permiso)"), "aviso de lo copiado y de lo que no", await toasts());
await click("#soClear");

// Plantilla editada sin BAJA: se vuelve a poner
await ev(`document.querySelector(".so-msg").open = true`);
await ev(`(() => { const t = document.getElementById("soTpl"); t.value = "Hola {nombre}, mañana a las 19:00 nos falta uno"; t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await sleep(500);
const wa2 = decodeURIComponent((await ev(`${cardOf("Marta Soler")}.querySelector(".btn-wa").href`)).split("text=")[1]);
check(wa2 === "Hola Marta, mañana a las 19:00 nos falta uno\n\nSi no quieres recibir más información, responde BAJA", "mensaje editado: la frase de BAJA vuelve al final", JSON.stringify(wa2));
await shot("reservas-socios-mensaje-375.jpg");
await reload(1500);
check((await ev(`document.getElementById("soTpl").value`)) === "Hola {nombre}, mañana a las 19:00 nos falta uno", "el mensaje se recuerda en este móvil");
await click("#soReset");
check((await ev(`document.getElementById("soTpl").value`)).startsWith("Hola {nombre}, hay partido abierto"), "«Restaurar mensaje»");

// Dar de baja (respondió BAJA) y deshacer
const baja = `${cardOf("Juan Pérez")}.querySelector("[data-baja]")`;
await ev(`${baja}.click()`);
check((await ev(`${baja}.textContent`)) === "Pulsa otra vez para dar de baja", "«Dar de baja» pide un segundo toque");
await ev(`${baja}.click()`);
await sleep(500);
const juan = await ev(`JSON.parse(localStorage.getItem("reservas-demo-v1")).socios.find(s => s.first_name === "Juan")`);
check(juan.info_opt_out === true && juan.info_opt_out_source === "club" && juan.info_opt_out_at, "baja guardada con fecha y «club»");
check(await ev(`${cardOf("Juan Pérez")}.classList.contains("is-out") && !${cardOf("Juan Pérez")}.querySelector(".btn-wa")`), "Juan queda marcado y sin WhatsApp");
check((await toasts()).includes("Juan Pérez ya no recibirá información"), "aviso con «Deshacer»");
await ev(`[...document.querySelectorAll("#toasts .toast-btn")].at(-1).click()`);
await sleep(500);
check(await ev(`!${cardOf("Juan Pérez")}.classList.contains("is-out")`), "«Deshacer» lo devuelve");

// Agenda (lo de siempre)
await click('.subtabs a[href="#/jugadores/agenda"]');
await sleep(800);
check((await ev(`location.hash`)) === "#/jugadores/agenda" && (await ev(`!!document.querySelector("#plist .prow")`)), "Agenda: la lista de siempre");
check(await ev(`document.querySelector('.subtabs a[aria-current="page"]')?.textContent === "Agenda" && document.querySelector('#tabs a[aria-current="page"]')?.textContent.includes("Jugadores")`), "Agenda dentro de Jugadores");
await click("#plist .prow");
await sleep(500);
check(await ev(`!!document.querySelector("dialog.sheet[open]")`), "la ficha de la agenda se sigue abriendo");
await shot("reservas-agenda-375.jpg", false);

// Sin el SQL de socios: lo dice y no rompe nada
await ev(`localStorage.setItem("reservas-demo-sin-socios", "1")`);
await go(`${BASE}/#/jugadores`, 300);
await reload(1500);
check((await ev(`document.querySelector("#solist").textContent`)).includes("La base de socios aún no está activada"), "sin socios-jugadores.sql: lo avisa");
await ev(`localStorage.removeItem("reservas-demo-sin-socios")`);

// Capturas
await reload(1500);
await shot("reservas-socios-375.jpg");
await size(1440, 900);
await reload(1500);
await shot("reservas-socios-1440.jpg");
check((await ev(`document.documentElement.scrollWidth`)) <= 1440, "escritorio sin scroll lateral");

console.log(`\n${passed} OK, ${failed} FALLOS`);
ch.kill();
process.exit(failed ? 1 : 0);
