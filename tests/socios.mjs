// Prueba de la lista de socios (sin navegador).   →   npm run test:socios
import {
  DEFAULT_TEMPLATE, PERMISO_NOTE, availabilityText, broadcastPhones, contactActions, ensureBaja, fillTemplate, filterSocios, firstName,
  hasPermission, permissionText, socioName, sortSocios,
} from "../src/socios.js";

let failed = 0;
const eq = (label, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) console.log("OK  ", label);
  else {
    failed++;
    console.log("FAIL", label, "\n     dio:     ", g, "\n     esperado:", w);
  }
};

const laia = { id: "1", first_name: "Laia", last_name: "Puig Serra", full_name: "Laia Puig Serra", phone: "644 111 222", level: "B", availability: ["lun-tarde", "lun-noche", "sab-manana"], info_opt_out: false, info_consent_at: "2026-12-01T10:00:00Z" };
const pau = { id: "2", first_name: "Pau", last_name: "Roca", full_name: "Pau Roca", phone: "633444555", level: "A", availability: ["dom-noche"], info_opt_out: true, info_consent_at: "2026-11-30T10:00:00Z", info_opt_out_at: "2026-12-01T12:00:00Z", info_opt_out_source: "club" };
const ona = { id: "3", first_name: "Ona", last_name: "Gil", full_name: "Ona Gil", phone: "+34 655 000 111", level: "C", availability: [], info_opt_out: false, info_consent_at: "2026-12-01T11:00:00Z" };
const marc = { id: "4", first_name: null, last_name: null, full_name: "Marc Vila", phone: "12", level: null, availability: ["mar-tarde", "jue-tarde"], info_opt_out: false };
const all = [laia, pau, ona, marc];

// Nombres
eq("nombre: nombre y apellidos", socioName(laia), "Laia Puig Serra");
eq("nombre: cuenta de antes, el nombre completo", socioName(marc), "Marc Vila");
eq("nombre de pila", firstName(laia), "Laia");
eq("nombre de pila de una cuenta de antes", firstName(marc), "Marc");
eq("orden alfabético (con tildes y sin nombre de pila)", sortSocios([pau, marc, ona, laia]).map((s) => s.id), ["1", "4", "3", "2"]);

// Disponibilidad en texto llano
eq("disponibilidad por días", availabilityText(laia.availability), "Lun: tarde y noche · Sáb: mañana");
eq("sin disponibilidad", availabilityText([]), "Sin disponibilidad indicada");
eq("todo el día", availabilityText(["vie-manana", "vie-mediodia", "vie-tarde", "vie-noche"]), "Vie: todo el día");
eq("la misma franja toda la semana", availabilityText(["lun-tarde", "mar-tarde", "mie-tarde", "jue-tarde", "vie-tarde", "sab-tarde", "dom-tarde"]), "Todos los días: tarde");
eq("tres franjas", availabilityText(["mie-noche", "mie-manana", "mie-tarde"]), "Mié: mañana, tarde y noche");

// Filtros
const ids = (l) => l.map((s) => s.id);
eq("sin filtros: todos", ids(filterSocios(all, {})), ["1", "2", "3", "4"]);
eq("nivel A o B", ids(filterSocios(all, { levels: ["A", "B"] })), ["1", "2"]);
eq("lunes (cualquier franja)", ids(filterSocios(all, { day: "lun" })), ["1"]);
eq("tarde (cualquier día)", ids(filterSocios(all, { slot: "tarde" })), ["1", "4"]);
eq("lunes por la noche", ids(filterSocios(all, { day: "lun", slot: "noche" })), ["1"]);
eq("sábado por la noche: nadie", ids(filterSocios(all, { day: "sab", slot: "noche" })), []);
eq("buscador sin tildes ni mayúsculas", ids(filterSocios(all, { q: "puig" })), ["1"]);
eq("buscador por teléfono", ids(filterSocios(all, { q: "633" })), ["2"]);
eq("buscador + nivel", ids(filterSocios(all, { q: "o", levels: ["C"] })), ["3"]);

// Mensaje de WhatsApp
eq("plantilla por defecto", DEFAULT_TEMPLATE, "Hola {nombre}, hay partido abierto en el Padel Mes Malgrat… Si no quieres recibir más información, responde BAJA");
eq("plantilla con el nombre", fillTemplate(DEFAULT_TEMPLATE, laia), "Hola Laia, hay partido abierto en el Padel Mes Malgrat… Si no quieres recibir más información, responde BAJA");
eq("si alguien borra la frase de BAJA, vuelve", fillTemplate("Hola {nombre}, mañana a las 19:00 falta uno", pau),
  "Hola Pau, mañana a las 19:00 falta uno\n\nSi no quieres recibir más información, responde BAJA");
eq("BAJA ya está (con otras palabras): no se repite", ensureBaja("Responde BAJA si no quieres más"), "Responde BAJA si no quieres más");
eq("mensaje vacío: solo la frase de BAJA", ensureBaja("  "), "Si no quieres recibir más información, responde BAJA");
eq("{nombre} varias veces", fillTemplate("{nombre}, ¿vienes? {nombre}!", ona).startsWith("Ona, ¿vienes? Ona!"), true);

// Permiso (casilla «Quiero recibir…», decisión de Jordi 01/12): solo con fecha de permiso y sin haberlo quitado
eq("dio el permiso: sí", hasPermission(laia), true);
eq("lo quitó (BAJA): no", hasPermission(pau), false);
eq("nunca lo dio (cuenta de antes): no, aunque no se haya dado de baja", hasPermission(marc), false);
eq("estado: nunca lo dio", permissionText(marc), "Sin permiso: no ha dado su permiso para WhatsApp ni llamadas.");
eq("estado: lo quitó", permissionText(pau), "Quitó su permiso el 1 dic: ni WhatsApp ni llamadas.");
eq("estado: con permiso, nada que avisar", permissionText(laia), "");

// Botones de cada socio: WhatsApp y llamar SOLO con permiso
eq("con permiso: WhatsApp, llamar y dar de baja", contactActions(laia), { wa: true, call: true, baja: true });
eq("quitó el permiso: sin WhatsApp, sin llamar y sin «Dar de baja»", contactActions(pau), { wa: false, call: false, baja: false });
eq("sin permiso: sin WhatsApp ni llamar (y nada que dar de baja)", contactActions(marc), { wa: false, call: false, baja: false });
const kim = { id: "5", first_name: "Kim", last_name: "Sala", phone: "12", level: "B", availability: [], info_opt_out: false, info_consent_at: "2026-12-01T09:00:00Z" };
eq("con permiso pero teléfono que no vale: ni WhatsApp ni llamar; sí dar de baja", contactActions(kim), { wa: false, call: false, baja: true });
eq("aviso junto al mensaje", PERMISO_NOTE, "Solo aparecen con WhatsApp los socios que han dado su permiso.");

// Copiar teléfonos para una lista de difusión: solo con permiso
eq("copiar teléfonos: solo quien dio permiso y con número válido",
  broadcastPhones([...all, kim]), { phones: ["+34644111222", "+34655000111"], noInfo: 2, noPhone: 1 });

console.log(failed ? `\n${failed} FALLOS` : "\nTodo OK");
process.exit(failed ? 1 : 0);
