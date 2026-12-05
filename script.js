const API = "https://doce-encanto-api.site-marketing-ads2026.workers.dev";
let token = "";
let products = [], ingredients = [], movements = [], employees = [], attendance = [], currentImage = "";
const $ = id => document.getElementById(id);
const money = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
  return fetch(`${API}${path}`, { ...options, headers }).then(async response => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Erro HTTP ${response.status}`);
    return data;
  });
}
function showNotice(message, error = false) {
  let el = $("apiNotice");
  if (!el) { el = document.createElement("div"); el.id = "apiNotice"; el.className = "api-notice"; document.querySelector(".main")?.prepend(el); }
  el.textContent = message; el.classList.toggle("error", error); el.hidden = false;
  clearTimeout(showNotice.timer); showNotice.timer = setTimeout(() => el.hidden = true, 6000);
}
function moneyValue(v) { return Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function normalizeProduct(p) { return { ...p, kind: "product", price: Number(p.price), stock: Number(p.stock), active: !!p.active, offerPrice: p.offerPrice == null ? null : Number(p.offerPrice) }; }
function normalizeIngredient(p) { return { ...p, kind: "ingredient", price: Number(p.price), stock: Number(p.stock), active: !!p.active, packQty: Number(p.packQty || 1) }; }
async function loadAll() {
  const results = await Promise.allSettled([
    api("/api/admin/products"),
    api("/api/admin/ingredients"),
    api("/api/admin/employees")
  ]);

  const [p, i, e] = results;

  if (p.status === "fulfilled") {
    products = (p.value.products || []).map(normalizeProduct);
  } else {
    showNotice("Não foi possível carregar os produtos: " + p.reason.message, true);
  }

  if (i.status === "fulfilled") {
    ingredients = (i.value.ingredients || []).map(normalizeIngredient);
  } else {
    showNotice("Não foi possível carregar os ingredientes: " + i.reason.message, true);
  }

  if (e.status === "fulfilled") {
    employees = e.value.employees || [];
  } else {
    employees = [];
    $("employeesRows").innerHTML =
      `<tr><td colspan="6">Erro ao carregar funcionários: ${esc(e.reason.message)}</td></tr>`;

    showNotice(
      "Não foi possível carregar os funcionários. Verifique a configuração do Worker e do D1.",
      true
    );
  }

  render();

  if (e.status === "fulfilled") {
    await loadAttendance();
  } else {
    $("attendanceRows").innerHTML =
      '<tr><td colspan="5">Não foi possível carregar os registros enquanto a API de funcionários estiver com erro.</td></tr>';
  }
}
function switchView(name) {
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  $("view-" + name)?.classList.add("active");
  document.querySelectorAll("[data-view]").forEach(a => a.classList.toggle("active", a.dataset.view === name));
  const labels = { dashboard: "Visão geral", produtos: "Produtos finais", ingredientes: "Matérias-primas", pedidos: "Pedidos", clientes: "Clientes", funcionarios: "Funcionários", usuarios: "Usuários", relatorios: "Relatórios" };
  $("viewTitle").textContent = labels[name] || name;
}
document.querySelectorAll("[data-view]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); switchView(a.dataset.view); }));
function renderTables() {
  $("productsRows").innerHTML = products.map(p => `<tr><td><div class="item-name"><div class="thumb">${p.image ? `<img src="${p.image}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:9px">` : "🍰"}</div><b>${esc(p.name)}</b></div></td><td>${esc(p.category || "—")}</td><td>${money(p.price)}</td><td>${p.offer && p.offerPrice ? `<span class="pill">${money(p.offerPrice)}</span>` : "—"}</td><td>${p.stock} ${esc(p.stockUnit || "un.")}</td><td>${p.active ? "Ativo" : "Inativo"}</td><td><button class="action" data-edit="product" data-id="${p.id}">Editar</button> <button class="action danger" data-delete="product" data-id="${p.id}">×</button></td></tr>`).join("") || '<tr><td colspan="7">Nenhum produto cadastrado.</td></tr>';
  $("ingredientsRows").innerHTML = ingredients.map(p => `<tr><td><div class="item-name"><div class="thumb">🌾</div><b>${esc(p.name)}</b></div></td><td>${esc(p.packName || p.stockUnit || "unidade")}</td><td>${p.packQty || 1} ${esc(p.baseUnit || "")}</td><td>${money(p.price)}</td><td>${p.stock} ${esc(p.stockUnit || "un.")}</td><td><button class="action" data-edit="ingredient" data-id="${p.id}">Editar</button> <button class="action danger" data-delete="ingredient" data-id="${p.id}">×</button></td></tr>`).join("") || '<tr><td colspan="6">Nenhum ingrediente cadastrado.</td></tr>';
}
function renderDashboard() {
  $("kProducts").textContent = products.filter(p => p.active).length; $("kIngredients").textContent = ingredients.length;
  $("kStock").textContent = [...products, ...ingredients].reduce((s, x) => s + Number(x.stock), 0); $("kMoves").textContent = "—";
  const ti = ingredients.reduce((s, x) => s + Number(x.stock), 0), tp = products.reduce((s, x) => s + Number(x.stock), 0), sum = ti + tp, pct = sum ? Math.round(ti / sum * 100) : 0;
  $("stockDonut").style.background = `conic-gradient(#31c8e5 0 ${pct}%,#ed799c ${pct}% 100%)`; $("donutPercent").textContent = pct + "%"; $("donutIngredients").textContent = ti; $("donutProducts").textContent = tp;
  $("movementChart").innerHTML = '<p class="muted">O painel de movimentações administrativas será conectado na próxima atualização da API.</p>';
  const all = [...ingredients, ...products]; $("lowStock").innerHTML = all.filter(x => Number(x.stock) <= 3).map(x => `<p class="between"><span>${esc(x.name)}</span><b>${x.stock} ${esc(x.stockUnit || "un.")}</b></p>`).join("") || '<p class="muted">Nenhum item com estoque baixo.</p>';
  $("popularList").innerHTML = products.slice().sort((a,b) => a.name.localeCompare(b.name)).slice(0,4).map(x => `<p class="between"><span>${esc(x.name)}</span><b>${x.stock} ${esc(x.stockUnit || "un.")}</b></p>`).join("") || '<p class="muted">Cadastre produtos para começar.</p>';
  $("ingredientValue").textContent = money(ingredients.reduce((s,x) => s + x.price*x.stock,0)); $("productValue").textContent = money(products.reduce((s,x) => s + x.price*x.stock,0));
}
function renderEmployees() {
  const active = employees.filter(e => Number(e.active) === 1);
  $("employeeTotal").textContent = employees.length;
  $("employeeActive").textContent = active.length;
  $("employeeManagers").textContent = active.filter(e => e.role === "manager").length;
  $("employeeStaff").textContent = active.filter(e => e.role === "employee").length;
  $("employeesRows").innerHTML = employees.map(e => `<tr>
    <td><b>${esc(e.name)}</b></td><td>${esc(e.username)}</td>
    <td>${e.role === "manager" ? "Gerente" : "Funcionário comum"}</td>
    <td><span class="employee-status ${Number(e.active) === 1 ? "active" : "inactive"}">${Number(e.active) === 1 ? "Ativo" : "Desativado"}</span></td>
    <td>${e.created_at ? new Date(e.created_at.replace(" ", "T") + (e.created_at.endsWith("Z") ? "" : "Z")).toLocaleDateString("pt-BR") : "—"}</td>
    <td class="employee-actions"><button class="action" data-employee-edit="${esc(e.id)}">Editar</button><button class="action ${Number(e.active) === 1 ? "danger" : ""}" data-employee-toggle="${esc(e.id)}" data-active="${Number(e.active) === 1 ? "1" : "0"}">${Number(e.active) === 1 ? "Desativar" : "Ativar"}</button></td>
  </tr>`).join("") || '<tr><td colspan="6">Nenhum funcionário cadastrado.</td></tr>';
}
async function loadAttendance() {
  const notice = $("attendanceNotice");
  try {
    const data = await api("/api/admin/attendance");
    attendance = data.attendance || [];
    $("attendanceRows").innerHTML = attendance.map(a => `<tr><td>${esc(a.employee_name || a.name || "—")}</td><td>${esc(a.date || "—")}</td><td>${esc(a.clock_in || a.entry_time || "—")}</td><td>${esc(a.clock_out || a.exit_time || "—")}</td><td>${esc(a.duration || "—")}</td></tr>`).join("") || '<tr><td colspan="5">Nenhum registro de entrada ou saída.</td></tr>';
    notice.textContent = "Registros de frequência carregados.";
    notice.classList.remove("notice-pending");
  } catch (err) {
    attendance = [];
    $("attendanceRows").innerHTML = '<tr><td colspan="5">A rota de frequência ainda não está disponível no Worker.</td></tr>';
    notice.textContent = "A área de frequência está pronta no painel, mas o Worker atual ainda não registra horários de entrada/saída nem possui GET /api/admin/attendance. É necessário atualizar o Worker para habilitar os horários reais.";
    notice.classList.add("notice-pending");
  }
}
function render() {
  renderTables();
  renderDashboard();
  renderEmployees();
  $("customersRows").innerHTML = '<tr><td colspan="4">A consulta de clientes será ativada quando as rotas de clientes forem adicionadas à API.</td></tr>';
  // A área de usuários permanece apenas visual até existir o novo D1 e as rotas do Worker.
  $("usersRows").innerHTML = '<tr><td colspan="6">Aguardando criação do banco D1 de usuários e integração com o Worker.</td></tr>';
}
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function openEditor(kind, item = null) {
  // Aceita somente os dois tipos de cadastro existentes.
  if (kind !== "product" && kind !== "ingredient") {
    showNotice("Tipo de cadastro inválido.", true);
    return;
  }

  const f = $("itemForm");
  f.reset();
  currentImage = item?.image || "";
  f.elements.kind.value = kind;
  f.elements.id.value = item?.id || "";

  const isIngredient = kind === "ingredient";

  $("formTitle").textContent = (item ? "Editar " : "Cadastrar ") +
    (isIngredient ? "matéria-prima" : "produto final");

  // Cada tipo de item mostra somente os campos que lhe pertencem.
  $("ingredientFields").classList.toggle("hidden", !isIngredient);
  $("productCategoryField").classList.toggle("hidden", isIngredient);
  f.elements.category.required = !isIngredient;
  f.elements.category.disabled = isIngredient;
  f.elements.category.value = isIngredient ? "" : (item?.category || "");

  $("offerToggleWrap").classList.toggle("hidden", isIngredient);
  $("offerToggle").checked = !isIngredient && !!item?.offer;
  $("offerFields").classList.toggle("hidden", isIngredient || !item?.offer);

  f.elements.active.checked = item?.active !== false;

  ["name", "description", "price", "stock", "packName", "packQty", "baseUnit", "stockUnit", "offerPrice"].forEach(k => {
    if (f.elements[k] && item?.[k] !== undefined) {
      f.elements[k].value = item[k];
    }
  });

  $("imagePreview").classList.toggle("hidden", !currentImage);
  if (currentImage) $("imagePreview").src = currentImage;

  $("itemDialog").showModal();
}
$("addProduct").onclick = () => openEditor("product"); $("addIngredient").onclick = () => openEditor("ingredient"); $("closeItem").onclick = () => $("itemDialog").close();
$("offerToggle").onchange = () => $("offerFields").classList.toggle("hidden", !$("offerToggle").checked);
$("itemForm").elements.imageFile.onchange = e => { const file = e.target.files[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => { $("imagePreview").src = reader.result; $("imagePreview").classList.remove("hidden"); }; reader.readAsDataURL(file); };
async function uploadSelectedImage(file, category) {
  const fd = new FormData();

  fd.append("file", file);
  fd.append("category", category);

  const data = await api("/api/admin/images/upload", {
    method: "POST",
    body: fd
  });

  return data.image?.url || "";
}
$("itemForm").onsubmit = async e => {
  e.preventDefault();

  const f = e.target;
  const d = Object.fromEntries(new FormData(f));
  const kind = f.elements.kind.value;
  const isIngredient = kind === "ingredient";

  // Não permite enviar um tipo diferente dos dois fluxos válidos.
  if (kind !== "ingredient" && kind !== "product") {
    showNotice("Tipo de cadastro inválido.", true);
    return;
  }

  // Matérias-primas sempre recebem a categoria fixa "Ingredientes".
  // Produtos finais precisam escolher uma categoria própria.
  const productCategories = ["Bolos", "Doces", "Sobremesas"];
  if (!isIngredient && !productCategories.includes(d.category)) {
    showNotice("Selecione uma categoria válida para o produto final.", true);
    return;
  }

  const item = {
    name: (d.name || "").trim(),
    description: d.description || "",
    category: isIngredient ? "Ingredientes" : d.category,
    price: Number(d.price),
    stock: Number(d.stock),
    active: f.elements.active.checked,
    image: currentImage,
    stockUnit: d.stockUnit || (isIngredient ? d.packName : "un.")
  };
  if (isIngredient) {
    Object.assign(item, {
      packName: d.packName || "unidade",
      packQty: Number(d.packQty) || 1,
      baseUnit: d.baseUnit || "unidade"
    });
  } else {
    Object.assign(item, {
      offer: f.elements.offer.checked,
      offerPrice: f.elements.offer.checked ? Number(d.offerPrice) : null
    });
  }
  const file = f.elements.imageFile.files[0]; const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
  try {
    if (file) {
  const imageCategory = isIngredient ? "ingredient" : "product";
  item.image = await uploadSelectedImage(file, imageCategory);
}
    const base = isIngredient ? "/api/admin/ingredients" : "/api/admin/products"; const id = d.id;
    await api(id ? `${base}/${encodeURIComponent(id)}` : base, { method: id ? "PATCH" : "POST", body: JSON.stringify(item) });
    $("itemDialog").close(); await loadAll(); showNotice("Item salvo no banco de dados.");
  } catch (err) { showNotice(err.message, true); } finally { btn.disabled = false; }
};
document.addEventListener("click", async e => {
  const edit = e.target.closest("[data-edit]"), del = e.target.closest("[data-delete]");
  if (edit) { const list = edit.dataset.edit === "ingredient" ? ingredients : products; const item = list.find(x => String(x.id) === edit.dataset.id); if (item) openEditor(edit.dataset.edit, item); }
  if (del && confirm("Deseja excluir este item do catálogo?")) { try { const base = del.dataset.delete === "ingredient" ? "/api/admin/ingredients" : "/api/admin/products"; await api(`${base}/${encodeURIComponent(del.dataset.id)}`, { method: "DELETE" }); await loadAll(); showNotice("Item excluído."); } catch (err) { showNotice(err.message, true); } }
});

// GERENCIAMENTO DE FUNCIONÁRIOS
function openEmployeeEditor(item = null) {
  const form = $("employeeForm");
  form.reset();
  form.elements.id.value = item?.id || "";
  form.elements.name.value = item?.name || "";
  form.elements.username.value = item?.username || "";
  form.elements.username.disabled = !!item;
  form.elements.role.value = item?.role || "employee";
  form.elements.active.checked = item ? Number(item.active) === 1 : true;
  form.elements.password.value = "";
  form.elements.password.required = !item;
  $("employeeFormTitle").textContent = item ? "Editar funcionário" : "Novo funcionário";
  $("employeePasswordLabel").textContent = item ? "Nova senha (opcional)" : "Senha inicial";
  $("employeePasswordHint").textContent = item ? "Deixe em branco para manter a senha atual. Se alterar, use pelo menos 10 caracteres." : "Mínimo de 10 caracteres.";
  $("employeeFeedback").textContent = "";
  $("employeeDialog").showModal();
}
$("addEmployee").onclick = () => openEmployeeEditor();
$("closeEmployee").onclick = () => $("employeeDialog").close();
$("refreshAttendance").onclick = loadAttendance;
$("employeeForm").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const id = form.elements.id.value;
  const password = form.elements.password.value;
  const body = {
    name: form.elements.name.value.trim(),
    role: form.elements.role.value,
    active: form.elements.active.checked
  };
  if (!id) {
    body.username = form.elements.username.value.trim().toLowerCase();
    body.password = password;
  } else if (password) {
    body.password = password;
  }
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  $("employeeFeedback").textContent = "Salvando...";
  try {
    await api(id ? `/api/admin/employees/${encodeURIComponent(id)}` : "/api/admin/employees", {
      method: id ? "PATCH" : "POST",
      body: JSON.stringify(body)
    });
    $("employeeDialog").close();
    await loadAll();
    showNotice(id ? "Funcionário atualizado." : "Funcionário cadastrado.");
  } catch (err) {
    $("employeeFeedback").textContent = err.message;
  } finally {
    button.disabled = false;
  }
};
document.addEventListener("click", async event => {
  const edit = event.target.closest("[data-employee-edit]");
  const toggle = event.target.closest("[data-employee-toggle]");
  if (edit) {
    const employee = employees.find(x => String(x.id) === edit.dataset.employeeEdit);
    if (employee) openEmployeeEditor(employee);
  }
  if (toggle) {
    const id = toggle.dataset.employeeToggle;
    const currentlyActive = toggle.dataset.active === "1";
    const employee = employees.find(x => String(x.id) === id);
    const action = currentlyActive ? "desativar" : "reativar";
    if (!confirm(`Deseja ${action} o acesso de ${employee?.name || "este funcionário"}?`)) return;
    toggle.disabled = true;
    try {
      await api(`/api/admin/employees/${encodeURIComponent(id)}`, {
        method: "PATCH", body: JSON.stringify({ active: !currentlyActive })
      });
      await loadAll();
      showNotice(currentlyActive ? "Acesso do funcionário desativado." : "Acesso do funcionário reativado.");
    } catch (err) {
      showNotice(err.message, true);
      toggle.disabled = false;
    }
  }
});

// Login: token mantido somente na memória desta página.
const gate = document.createElement("section"); gate.className = "auth-gate"; gate.id = "authGate"; gate.innerHTML = `<form class="auth-card" id="adminLogin"><div class="brand">DE<span>✦</span></div><p class="muted">DOCE ENCANTO · ADMIN</p><h1>Acesso administrativo</h1><label>Senha administrativa<input name="secret" type="password" required autocomplete="current-password" placeholder="Digite sua senha"></label><p id="loginError" class="login-error"></p><button class="primary" type="submit">Entrar no painel</button></form>`; document.body.append(gate);
$("adminLogin").onsubmit = async e => {
  e.preventDefault();

  const form = e.currentTarget;
  const btn = form.querySelector("button");

  btn.disabled = true;
  $("loginError").textContent = "";

  try {
    const data = await fetch(`${API}/api/admin/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        secret: form.elements.secret.value
      })
    }).then(async response => {
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || "Falha no login.");
      }

      return result;
    });

    token = data.token;
    gate.remove();

    // O login já foi concluído.
    // Erros de carregamento não devem voltar para o formulário de login.
    try {
      await loadAll();
    } catch (err) {
      showNotice(
        "Login realizado, mas houve um erro ao carregar o painel: " + err.message,
        true
      );
    }

  } catch (err) {
    const loginError = $("loginError");

    if (loginError) {
      loginError.textContent = err.message;
    }

  } finally {
    btn.disabled = false;
  }
};
const topUser = document.querySelector(".topbar .row"); if (topUser) { const out = document.createElement("button"); out.className = "action"; out.textContent = "Sair"; out.onclick = () => { token = ""; location.reload(); }; topUser.append(out); }
