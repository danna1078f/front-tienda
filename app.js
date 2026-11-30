"use strict";

const API_URL = "https://tienda-api-byob.onrender.com/api/v1/products";

const $ = (selector) => document.querySelector(selector);
const money = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

// Colores por categoría (se asignan en orden alfabético)
const TINTS = [
  { tint: "#DCE6FF", ink: "#1F3A8A" },
  { tint: "#D9F0E1", ink: "#17603A" },
  { tint: "#FFE9C2", ink: "#7A4B00" },
  { tint: "#FFDDE3", ink: "#8F1D3A" },
  { tint: "#E7DEFF", ink: "#4A2C99" },
  { tint: "#D2F0F0", ink: "#0F5D63" },
];

const state = { products: [], category: "Todas", search: "", editingId: null };

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ---------- API ---------- */

async function api(path = "", options = {}) {
  const headers = options.body ? { "Content-Type": "application/json" } : {};
  const res = await fetch(API_URL + path, { ...options, headers });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.message) || `Error ${res.status}`);
  return data;
}

async function load() {
  setStatus("loading", "Cargando productos… Si el servidor estaba inactivo, la primera carga puede tardar hasta un minuto.");
  $("#grid").innerHTML = "";
  try {
    state.products = await api();
    render();
  } catch (err) {
    setStatus("error", `No se pudieron cargar los productos. ${err.message}`);
  }
}

/* ---------- Vista ---------- */

function setStatus(kind, message) {
  const el = $("#status");
  if (!kind) { el.hidden = true; el.innerHTML = ""; return; }
  el.hidden = false;
  el.className = `status ${kind}`;
  el.innerHTML = `<p>${esc(message)}</p>` + (kind === "error" ? `<button class="btn" type="button" id="retry">Reintentar</button>` : "");
}

function render() {
  const cats = [...new Set(state.products.map((p) => p.category))].sort((a, b) => a.localeCompare(b, "es"));
  if (state.category !== "Todas" && !cats.includes(state.category)) state.category = "Todas";
  const tints = new Map(cats.map((c, i) => [c, TINTS[i % TINTS.length]]));

  const chip = (label, n) =>
    `<button type="button" class="chip" data-cat="${esc(label)}" aria-pressed="${state.category === label}">${esc(label)}<span class="n">${n}</span></button>`;
  $("#chips").innerHTML = chip("Todas", state.products.length) +
    cats.map((c) => chip(c, state.products.filter((p) => p.category === c).length)).join("");
  $("#categories").innerHTML = cats.map((c) => `<option value="${esc(c)}"></option>`).join("");

  const q = state.search.trim().toLowerCase();
  const list = state.products.filter((p) =>
    (state.category === "Todas" || p.category === state.category) &&
    (!q || p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)));

  const n = list.length;
  $("#count").textContent = n === state.products.length
    ? `${n} ${n === 1 ? "producto" : "productos"}`
    : `${n} de ${state.products.length} productos`;

  if (n === 0) {
    setStatus("empty", state.products.length === 0
      ? "Todavía no hay productos. Crea el primero con «Nuevo producto»."
      : "Ningún producto coincide con la búsqueda.");
  } else {
    setStatus(null);
  }

  $("#grid").innerHTML = list.map((p) => {
    const t = tints.get(p.category);
    const stockClass = p.stock === 0 ? "out" : p.stock <= 10 ? "low" : "";
    const stockText = p.stock === 0 ? "Agotado" : p.stock <= 10 ? `Quedan ${p.stock}` : `${p.stock} disponibles`;
    return `
      <article class="card ${p.active ? "" : "off"}" style="--tint:${t.tint};--tint-ink:${t.ink}">
        <div class="card-top">
          <span class="cat">${esc(p.category)}</span>${p.active ? "" : '<span class="badge">Inactivo</span>'}
          <span class="initial" aria-hidden="true">${esc(p.name.charAt(0))}</span>
          <span class="tag">${money.format(p.price)}</span>
        </div>
        <div class="card-body">
          <h3>${esc(p.name)}</h3>
          <p class="desc">${esc(p.description)}</p>
          <p class="stock ${stockClass}">${stockText}</p>
        </div>
        <div class="card-actions">
          <button class="btn" type="button" data-action="edit" data-id="${esc(p._id)}">Editar</button>
          <button class="btn del" type="button" data-action="delete" data-id="${esc(p._id)}">Eliminar</button>
        </div>
      </article>`;
  }).join("");
}

function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 2800);
}

/* ---------- Formulario ---------- */

function openForm(product) {
  state.editingId = product ? product._id : null;
  $("#dialog-title").textContent = product ? "Editar producto" : "Nuevo producto";
  $("#btn-save").textContent = product ? "Guardar cambios" : "Crear producto";
  $("#f-name").value = product ? product.name : "";
  $("#f-description").value = product ? product.description : "";
  $("#f-category").value = product ? product.category : "";
  $("#f-price").value = product ? product.price : "";
  $("#f-stock").value = product ? product.stock : 0;
  $("#f-active").checked = product ? product.active : true;
  $("#form-error").hidden = true;
  $("#dialog").showModal();
}

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    name: $("#f-name").value.trim(),
    description: $("#f-description").value.trim(),
    category: $("#f-category").value.trim(),
    price: Number($("#f-price").value),
    stock: Number($("#f-stock").value),
    active: $("#f-active").checked,
  };
  const editing = state.editingId;
  const button = $("#btn-save");
  button.disabled = true;
  try {
    await api(editing ? `/${editing}` : "", { method: editing ? "PUT" : "POST", body: JSON.stringify(payload) });
    $("#dialog").close();
    toast(editing ? "Cambios guardados" : "Producto creado");
    state.products = await api();
    render();
  } catch (err) {
    $("#form-error").textContent = err.message;
    $("#form-error").hidden = false;
  } finally {
    button.disabled = false;
  }
});

/* ---------- Eventos ---------- */

$("#btn-new").addEventListener("click", () => openForm(null));
$("#btn-cancel").addEventListener("click", () => $("#dialog").close());
$("#search").addEventListener("input", (e) => { state.search = e.target.value; render(); });

$("#chips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) { state.category = chip.dataset.cat; render(); }
});

$("#status").addEventListener("click", (e) => {
  if (e.target.id === "retry") load();
});

$("#grid").addEventListener("click", async (e) => {
  const button = e.target.closest("button[data-action]");
  if (!button) return;
  const product = state.products.find((p) => p._id === button.dataset.id);
  if (!product) return;

  if (button.dataset.action === "edit") {
    openForm(product);
  } else if (confirm(`¿Eliminar «${product.name}»? Esta acción no se puede deshacer.`)) {
    try {
      await api(`/${product._id}`, { method: "DELETE" });
      state.products = state.products.filter((p) => p._id !== product._id);
      render();
      toast("Producto eliminado");
    } catch (err) {
      toast(err.message);
    }
  }
});

load();
