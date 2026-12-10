window.APP_CONFIG = {
    API_URL: "https://globalspeak-ix8p.onrender.com",
    API_ALIADO_URL: "https://proyecto-nube-grupo-8.onrender.com/libros",
    ADMIN_PASSWORD: "GlobalSpeak2026",
    USE_API: true
};

(() => {
    const $ = selector => document.querySelector(selector);
    const $$ = selector => [...document.querySelectorAll(selector)];
    const PLACEHOLDER_IMAGE =
        "https://placehold.co/640x360/e7f4f2/123c55?text=Global+Speak";

    const money = value => new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 0
    }).format(Number(value) || 0);

    const readLocal = key => {
        try {
            return JSON.parse(localStorage.getItem(key) || "[]");
        } catch {
            return [];
        }
    };

    const writeLocal = (key, data) => {
        localStorage.setItem(key, JSON.stringify(data));
    };

    const createId = () => crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    const toast = message => {
        const element = $("#toast");
        if (!element) return;

        element.textContent = message;
        element.classList.add("show");
        clearTimeout(window.gsToastTimer);
        window.gsToastTimer = setTimeout(() => element.classList.remove("show"), 2800);
    };

    const api = async (path, options = {}) => {
        const baseUrl = window.APP_CONFIG.API_URL.replace(/\/+$/, "");
        const response = await fetch(`${baseUrl}${path}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...(options.headers || {})
            }
        });

        if (response.status === 204) return null;

        let body;
        try {
            body = await response.json();
        } catch {
            body = {};
        }

        if (!response.ok) {
            const detail = typeof body.detail === "string"
                ? body.detail
                : "No fue posible completar la solicitud.";
            throw new Error(detail);
        }

        return body;
    };

    const store = {
        async getEnrollments() {
            return window.APP_CONFIG.USE_API
                ? api("/matriculas")
                : readLocal("gs_enrollments");
        },

        async createEnrollment(data) {
            if (window.APP_CONFIG.USE_API) {
                return api("/matriculas", {
                    method: "POST",
                    body: JSON.stringify(data)
                });
            }

            const records = readLocal("gs_enrollments");
            const record = { id: createId(), ...data };
            writeLocal("gs_enrollments", [...records, record]);
            return record;
        },

        async updateEnrollment(id, data) {
            if (window.APP_CONFIG.USE_API) {
                return api(`/matriculas/${encodeURIComponent(id)}`, {
                    method: "PUT",
                    body: JSON.stringify(data)
                });
            }

            const records = readLocal("gs_enrollments").map(record =>
                record.id === id ? { ...record, ...data } : record
            );
            writeLocal("gs_enrollments", records);
            return records.find(record => record.id === id);
        },

        async deleteEnrollment(id) {
            if (window.APP_CONFIG.USE_API) {
                return api(`/matriculas/${encodeURIComponent(id)}`, {
                    method: "DELETE"
                });
            }

            writeLocal(
                "gs_enrollments",
                readLocal("gs_enrollments").filter(record => record.id !== id)
            );
        }
    };

    const state = {
        records: [],
        filter: "all",
        editingId: null,
        isAdmin: sessionStorage.getItem("gs_admin") === "true"
    };

    const elements = {
        catalogView: $("#catalog-view"),
        dashboardView: $("#dashboard-view"),
        catalogFeedback: $("#catalog-feedback"),
        cardsContainer: $("#cards-container"),
        formSection: $("#seccion-formulario"),
        form: $("#enrollment-form"),
        formTitle: $("#form-title"),
        formFeedback: $("#form-feedback"),
        previewWrap: $("#preview-wrap"),
        previewImage: $("#image-preview"),
        imageInput: $("#imagen-url"),
        adminDialog: $("#admin-dialog"),
        adminToggle: $("#admin-toggle"),
        loginForm: $("#admin-login-form"),
        loginFeedback: $("#login-feedback")
    };

    function setAdminMode(enabled) {
        state.isAdmin = enabled;
        sessionStorage.setItem("gs_admin", String(enabled));
        $$(".admin-only").forEach(element => {
            element.hidden = !enabled;
        });
        elements.adminToggle.textContent = enabled
            ? "Salir del modo admin"
            : "Acceso administrador";
        elements.adminToggle.classList.toggle("admin-active", enabled);
        renderCards();
    }

    function showView(viewName) {
        const isCatalog = viewName === "catalog";
        elements.catalogView.hidden = !isCatalog;
        elements.dashboardView.hidden = isCatalog;

        $$("[data-view]").forEach(button => {
            const active = button.dataset.view === viewName;
            button.classList.toggle("active", active);
            button.setAttribute("aria-current", active ? "page" : "false");
        });

        if (!isCatalog) loadDashboard();
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function openAdminDialog(requestedView = null) {
        elements.loginFeedback.textContent = "";
        elements.loginForm.reset();
        elements.adminDialog.dataset.requestedView = requestedView || "";

        if (typeof elements.adminDialog.showModal === "function") {
            elements.adminDialog.showModal();
        } else {
            elements.adminDialog.setAttribute("open", "");
        }

        $("#admin-password").focus();
    }

    function closeAdminDialog() {
        if (typeof elements.adminDialog.close === "function") {
            elements.adminDialog.close();
        } else {
            elements.adminDialog.removeAttribute("open");
        }
    }

    function setFormEnabled(enabled) {
        elements.form.querySelectorAll("input, select, button").forEach(control => {
            control.disabled = !enabled;
        });
    }

    function closeForm() {
        state.editingId = null;
        elements.form.reset();
        elements.formFeedback.textContent = "";
        elements.previewImage.removeAttribute("src");
        elements.previewWrap.hidden = true;
        elements.formTitle.textContent = "Nueva matrícula";
        elements.formSection.hidden = true;
        elements.catalogView.hidden = false;
        setFormEnabled(false);
    }

    function openForm(record = null) {
        if (!state.isAdmin) {
            openAdminDialog("catalog");
            return;
        }

        state.editingId = record ? String(record.id || record._id) : null;
        elements.form.reset();
        elements.formFeedback.textContent = "";
        elements.formTitle.textContent = record ? "Editar matrícula" : "Nueva matrícula";
        $("#save-form").textContent = record ? "Guardar cambios" : "Guardar matrícula";

        if (record) {
            $("#estudiante").value = record.estudiante || "";
            $("#idioma-nivel").value = record.idioma_nivel || "";
            $("#valor-curso").value = record.valor_curso || "";
            $("#pagado").value = String(record.pagado === true);
            $("#imagen-url").value = record.imagen_url || "";
            elements.previewImage.src = record.imagen_url || PLACEHOLDER_IMAGE;
            elements.previewWrap.hidden = !record.imagen_url;
        }

        setFormEnabled(true);
        elements.catalogView.hidden = true;
        elements.formSection.hidden = false;
        elements.formSection.scrollIntoView({ behavior: "smooth", block: "start" });
        $("#estudiante").focus();
    }

    function createStatusBadge(paid) {
        const badge = document.createElement("span");
        badge.className = `status-badge ${paid ? "status-paid" : "status-pending"}`;
        badge.textContent = paid ? "Matriculado" : "Pago pendiente";
        return badge;
    }

    function renderCards() {
        const records = state.records.filter(record =>
            state.filter === "all"
            || (state.filter === "paid" && record.pagado === true)
            || (state.filter === "pending" && record.pagado !== true)
        );

        $("#record-count").textContent =
            `${records.length} ${records.length === 1 ? "registro" : "registros"}`;
        elements.cardsContainer.replaceChildren();

        if (!records.length) {
            const empty = document.createElement("p");
            empty.className = "empty-state";
            empty.textContent = "No hay matrículas para mostrar en esta categoría.";
            elements.cardsContainer.append(empty);
            return;
        }

        records.forEach(record => {
            const card = document.createElement("article");
            card.className = "student-card";

            const image = document.createElement("img");
            image.className = "card-image";
            image.src = record.imagen_url || PLACEHOLDER_IMAGE;
            image.alt = `Imagen de ${record.estudiante || "estudiante"}`;
            image.addEventListener("error", () => {
                image.src = PLACEHOLDER_IMAGE;
            }, { once: true });

            const content = document.createElement("div");
            content.className = "card-content";

            const topLine = document.createElement("div");
            topLine.className = "card-topline";

            const name = document.createElement("h3");
            name.className = "student-name";
            name.textContent = record.estudiante || "Sin nombre";

            const course = document.createElement("p");
            course.className = "course-level";
            course.textContent = record.idioma_nivel || "Programa no especificado";

            const priceLabel = document.createElement("span");
            priceLabel.className = "card-price-label";
            priceLabel.textContent = "Valor del curso";

            const price = document.createElement("strong");
            price.className = "card-price";
            price.textContent = money(record.valor_curso);

            topLine.append(name, createStatusBadge(record.pagado === true));
            content.append(topLine, course, priceLabel, price);

            if (state.isAdmin) {
                const actions = document.createElement("div");
                actions.className = "card-actions";

                const editButton = document.createElement("button");
                editButton.type = "button";
                editButton.className = "button button-secondary";
                editButton.dataset.cardAction = "edit";
                editButton.dataset.recordId = String(record.id || record._id || "");
                editButton.textContent = "Editar";

                const statusButton = document.createElement("button");
                statusButton.type = "button";
                statusButton.className = "button button-secondary";
                statusButton.dataset.cardAction = "toggle-status";
                statusButton.dataset.recordId = String(record.id || record._id || "");
                statusButton.textContent = record.pagado
                    ? "Marcar pendiente"
                    : "Marcar pagado";

                const deleteButton = document.createElement("button");
                deleteButton.type = "button";
                deleteButton.className = "button button-danger";
                deleteButton.dataset.cardAction = "delete";
                deleteButton.dataset.recordId = String(record.id || record._id || "");
                deleteButton.textContent = "Eliminar";

                actions.append(editButton, statusButton, deleteButton);
                content.append(actions);
            }

            card.append(image, content);
            elements.cardsContainer.append(card);
        });
    }

    async function loadRecords({ silent = false } = {}) {
        if (!silent) {
            elements.catalogFeedback.textContent = "";
            elements.cardsContainer.innerHTML =
                '<p class="loading-state">Cargando matrículas...</p>';
        }

        try {
            const records = await store.getEnrollments();
            if (!Array.isArray(records)) {
                throw new Error("La API devolvió un formato no válido.");
            }
            state.records = records;
            renderCards();
            return true;
        } catch (error) {
            console.error(error);
            elements.catalogFeedback.textContent =
                `No fue posible cargar las matrículas: ${error.message}`;
            elements.cardsContainer.innerHTML =
                '<p class="empty-state">El catálogo no está disponible en este momento.</p>';
            return false;
        }
    }

    function renderDashboard() {
        const paid = state.records.filter(record => record.pagado === true);
        const pending = state.records.filter(record => record.pagado !== true);
        const revenue = paid.reduce(
            (total, record) => total + Number(record.valor_curso || 0),
            0
        );

        $("#stat-enrollments").textContent = state.records.length;
        $("#stat-paid").textContent = paid.length;
        $("#stat-pending").textContent = pending.length;
        $("#stat-revenue").textContent = money(revenue);

        const tbody = $("#recent-enrollments");
        const recent = state.records.slice(0, 5);
        tbody.replaceChildren();

        if (!recent.length) {
            tbody.innerHTML =
                '<tr><td colspan="4" class="empty-cell">Aún no hay matrículas registradas.</td></tr>';
            return;
        }

        recent.forEach(record => {
            const row = document.createElement("tr");
            const name = document.createElement("td");
            name.textContent = record.estudiante || "Sin nombre";
            const course = document.createElement("td");
            course.textContent = record.idioma_nivel || "Sin programa";
            const price = document.createElement("td");
            price.textContent = money(record.valor_curso);
            const statusCell = document.createElement("td");
            statusCell.append(createStatusBadge(record.pagado === true));
            row.append(name, course, price, statusCell);
            tbody.append(row);
        });
    }

    async function loadDashboard() {
        if (!state.isAdmin) {
            openAdminDialog("dashboard");
            return;
        }

        const loaded = await loadRecords({ silent: true });
        if (loaded) renderDashboard();
    }

    async function handleCardAction(button) {
        const recordId = button.dataset.recordId;
        const record = state.records.find(item =>
            String(item.id || item._id) === recordId
        );

        if (!record) {
            elements.catalogFeedback.textContent =
                "No se encontró la matrícula. Actualiza el catálogo e inténtalo de nuevo.";
            return;
        }

        if (button.dataset.cardAction === "edit") {
            openForm(record);
            return;
        }

        if (
            button.dataset.cardAction === "delete"
            && !window.confirm(`¿Deseas eliminar la matrícula de ${record.estudiante}?`)
        ) {
            return;
        }

        button.disabled = true;
        elements.catalogFeedback.textContent = "";

        try {
            if (button.dataset.cardAction === "delete") {
                await store.deleteEnrollment(recordId);
                toast("Matrícula eliminada correctamente.");
            } else {
                await store.updateEnrollment(recordId, {
                    pagado: record.pagado !== true
                });
                toast("Estado de pago actualizado.");
            }
            await loadRecords();
        } catch (error) {
            console.error(error);
            elements.catalogFeedback.textContent =
                `No fue posible completar la acción: ${error.message}`;
            button.disabled = false;
        }
    }

    async function loadAlliedServices() {
        const container = $("#contenedor-aliados");
        const statusMessage = $("#estado-aliados");
        const reloadButton = $("#btn-recargar-aliados");

        statusMessage.hidden = false;
        statusMessage.textContent = "Consultando catálogo en vivo del servidor aliado...";
        container.replaceChildren();
        reloadButton.disabled = true;

        try {
            const response = await fetch(window.APP_CONFIG.API_ALIADO_URL);
            if (!response.ok) {
                throw new Error(`El servidor respondió con estado HTTP ${response.status}`);
            }

            const records = await response.json();
            if (!Array.isArray(records)) {
                throw new Error("La API aliada devolvió un formato no válido.");
            }

            const services = records.filter(item => item && typeof item === "object").slice(0, 4);
            if (!services.length) {
                statusMessage.textContent =
                    "El servicio aliado está en línea, pero no tiene registros publicados.";
                return;
            }

            statusMessage.hidden = true;
            services.forEach(item => {
                const card = document.createElement("article");
                card.className = "student-card tarjeta-aliada";

                const origin = document.createElement("span");
                origin.className = "etiqueta-origen";
                origin.textContent = "Aliado";

                const image = document.createElement("img");
                image.className = "card-image";
                image.src = item.imagen_url || PLACEHOLDER_IMAGE;
                image.alt = item.titulo || "Servicio aliado";
                image.addEventListener("error", () => {
                    image.src = PLACEHOLDER_IMAGE;
                }, { once: true });

                const content = document.createElement("div");
                content.className = "card-content";
                const title = document.createElement("h3");
                title.className = "student-name";
                title.textContent = item.titulo || "Libro sin título";
                const author = document.createElement("p");
                author.className = "course-level";
                author.textContent = `Autor: ${item.autor || "No especificado"}`;
                const isbn = document.createElement("p");
                isbn.className = "course-level";
                isbn.textContent = `ISBN: ${item.codigo_isbn || "No disponible"}`;
                content.append(title, author, isbn);
                card.append(origin, image, content);
                container.append(card);
            });
        } catch (error) {
            console.error(error);
            statusMessage.textContent =
                "No fue posible cargar los servicios aliados en este momento.";
        } finally {
            reloadButton.disabled = false;
        }
    }

    $$("[data-view]").forEach(button => {
        button.addEventListener("click", () => {
            if (button.dataset.view === "dashboard" && !state.isAdmin) {
                openAdminDialog("dashboard");
                return;
            }
            showView(button.dataset.view);
        });
    });

    $$("[data-scroll]").forEach(button => {
        button.addEventListener("click", () => {
            document.getElementById(button.dataset.scroll)?.scrollIntoView({
                behavior: "smooth"
            });
        });
    });

    $$("[data-filter]").forEach(button => {
        button.addEventListener("click", () => {
            state.filter = button.dataset.filter;
            $$("[data-filter]").forEach(filterButton => {
                const active = filterButton === button;
                filterButton.classList.toggle("active", active);
                filterButton.setAttribute("aria-pressed", String(active));
            });
            renderCards();
        });
    });

    elements.cardsContainer.addEventListener("click", event => {
        const button = event.target.closest("[data-card-action]");
        if (button && !button.disabled) handleCardAction(button);
    });

    elements.adminToggle.addEventListener("click", () => {
        if (state.isAdmin) {
            setAdminMode(false);
            closeForm();
            showView("catalog");
            toast("Sesión administrativa cerrada.");
        } else {
            openAdminDialog();
        }
    });

    $("#close-admin-dialog").addEventListener("click", closeAdminDialog);
    elements.adminDialog.addEventListener("click", event => {
        if (event.target === elements.adminDialog) closeAdminDialog();
    });

    elements.loginForm.addEventListener("submit", event => {
        event.preventDefault();
        const password = $("#admin-password").value;

        if (password !== window.APP_CONFIG.ADMIN_PASSWORD) {
            elements.loginFeedback.textContent = "Contraseña incorrecta.";
            $("#admin-password").select();
            return;
        }

        const requestedView = elements.adminDialog.dataset.requestedView;
        setAdminMode(true);
        closeAdminDialog();
        toast("Modo administrador activado.");

        if (requestedView === "dashboard") showView("dashboard");
        if (requestedView === "catalog") openForm();
    });

    $("#open-form").addEventListener("click", () => openForm());
    $("#cancel-form").addEventListener("click", closeForm);
    $("#refresh-dashboard").addEventListener("click", loadDashboard);
    $("#btn-recargar-aliados").addEventListener("click", loadAlliedServices);

    elements.imageInput.addEventListener("input", () => {
        const value = elements.imageInput.value.trim();
        if (!value || !elements.imageInput.validity.valid) {
            elements.previewWrap.hidden = true;
            elements.previewImage.removeAttribute("src");
            return;
        }
        elements.previewImage.src = value;
        elements.previewWrap.hidden = false;
    });

    elements.previewImage.addEventListener("error", () => {
        elements.previewWrap.hidden = true;
    });

    elements.form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!elements.form.reportValidity()) return;

        const submitButton = $("#save-form");
        const data = {
            estudiante: $("#estudiante").value.trim(),
            idioma_nivel: $("#idioma-nivel").value.trim(),
            valor_curso: Number($("#valor-curso").value),
            pagado: $("#pagado").value === "true",
            imagen_url: elements.imageInput.value.trim()
        };

        submitButton.disabled = true;
        elements.formFeedback.textContent = "";

        try {
            if (state.editingId) {
                await store.updateEnrollment(state.editingId, data);
                toast("Matrícula actualizada.");
            } else {
                await store.createEnrollment(data);
                toast("Matrícula creada.");
            }

            closeForm();
            await loadRecords();
        } catch (error) {
            console.error(error);
            elements.formFeedback.textContent =
                `No fue posible guardar la matrícula: ${error.message}`;
            submitButton.disabled = false;
        }
    });

    const today = new Intl.DateTimeFormat("es-CO", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(new Date());
    $("#today-date").textContent = today;

    setAdminMode(state.isAdmin);
    loadRecords();
    loadAlliedServices();
})();
