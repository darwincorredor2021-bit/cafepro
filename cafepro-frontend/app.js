// =====================================================================
// app.js — Lógica del frontend de CaféPro
// Todo el comportamiento de la página vive en la clase GestorCafePro:
// inicio de sesión, registros de cosecha, precio del café, clima, fase
// lunar, calendario, noticias y tienda de insumos.
// =====================================================================

const URL_BACKEND_NUBE = 'https://cafepro-backend.onrender.com'; // servidor en producción (Render)
const URL_BACKEND_LOCAL = 'http://localhost:3000';               // servidor en tu computador

const ESTA_EN_LOCAL = ['localhost', '127.0.0.1', ''].includes(location.hostname);
const URL_BACKEND = ESTA_EN_LOCAL ? URL_BACKEND_LOCAL : URL_BACKEND_NUBE;

class GestorCafePro {
    constructor() {
        this.baseUrl = URL_BACKEND;
        this.apiUrl = `${URL_BACKEND}/api`;

        this.userData = {
            id: null,
            finca: "",
            agricultor: "",
            registros: []
        };

        this.precioReferenciaHoy = 2040000;
        this.precioCargado = false;
        this.kilosPorCarga = 125;

        // Estado de la Tienda
        this.categoriaActual = 'Todos';
        this.categoriasCargadas = false;

        this.init();
    }

    init() {
        this.verificarSesion();
        this.actualizarReloj();
        setInterval(() => this.actualizarReloj(), 1000);
        this.calcularFaseLunar();
        this.obtenerClimaDesdeAPI();
        this.asignarEventos();
        this.despertarServidor();
        this.actualizarPrecioRealTime();
        this.cargarNoticias();
        this.actualizarBadgeCarrito();
        this.actualizarCabeceraSeccion('inicio', false);
        requestAnimationFrame(() => this.moverIndicadorNav('inicio'));
    }

    async despertarServidor() {
        try {
            await fetch(`${this.baseUrl}/`);
        } catch (error) {
            console.warn('El servidor aún no responde (puede estar despertando):', error);
        }
    }

    // -----------------------------------------------------------------
    // EVENTOS
    // -----------------------------------------------------------------

    asignarEventos() {
        const formRegistro = document.getElementById('form-registro-inicial');
        if (formRegistro) formRegistro.addEventListener('submit', (e) => this.completarRegistro(e));

        const btnCerrar = document.getElementById('btn-cerrar-sesion');
        if (btnCerrar) btnCerrar.addEventListener('click', () => this.cerrarSesion());

        const btnToggleCal = document.getElementById('btn-toggle-calendar');
        if (btnToggleCal) btnToggleCal.addEventListener('click', () => this.toggleCalendar());

        const btnActualizarPre = document.getElementById('btn-actualizar-precio');
        if (btnActualizarPre) btnActualizarPre.addEventListener('click', () => this.actualizarPrecioRealTime());

        const formFinanzas = document.getElementById('form-finanzas');
        if (formFinanzas) formFinanzas.addEventListener('submit', (e) => this.registrarFinanzas(e));

        const historial = document.getElementById('historial-finanzas');
        if (historial) {
            historial.addEventListener('click', (e) => {
                const btnEliminar = e.target.closest('[data-eliminar]');
                if (btnEliminar) this.eliminarRegistro(btnEliminar.getAttribute('data-eliminar'));

                const btnEditar = e.target.closest('[data-editar]');
                if (btnEditar) this.editarRegistro(btnEditar.getAttribute('data-editar'));
            });
        }

        const formCuenta = document.getElementById('form-cuenta');
        if (formCuenta) formCuenta.addEventListener('submit', (e) => this.actualizarCuenta(e));

        const btnEliminarCuenta = document.getElementById('btn-eliminar-cuenta');
        if (btnEliminarCuenta) btnEliminarCuenta.addEventListener('click', () => this.eliminarCuenta());

        // Barra inferior de navegación
        document.querySelectorAll('.nav-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tabId = e.currentTarget.getAttribute('data-tab');
                this.cambiarTab(tabId);
            });
        });

        // Recoloca la pastilla deslizante si cambia el tamaño de la ventana
        window.addEventListener('resize', () => {
            const activa = document.querySelector('.nav-btn.nav-active');
            this.moverIndicadorNav(activa ? activa.getAttribute('data-tab') : 'inicio');
        });

        // ---- Eventos de la Tienda ----
        const btnVerCatalogo = document.getElementById('btnVerCatalogo');
        if (btnVerCatalogo) {
            btnVerCatalogo.addEventListener('click', () => this.mostrarVistaTienda('catalogo'));
        }

        const btnVerMisPedidos = document.getElementById('btnVerMisPedidos');
        if (btnVerMisPedidos) {
            btnVerMisPedidos.addEventListener('click', () => this.mostrarVistaTienda('pedidos'));
        }

        const formBuscarTienda = document.getElementById('formBuscarTienda');
        if (formBuscarTienda) {
            formBuscarTienda.addEventListener('submit', (e) => this.cargarProductos(e));
        }

        const inputBusqueda = document.getElementById('busquedaTienda');
        if (inputBusqueda) {
            const buscarDebounced = this.buscarConDebounce(() => this.cargarProductos(), 300);
            inputBusqueda.addEventListener('input', buscarDebounced);
        }

        const listaCategorias = document.getElementById('listaCategorias');
        if (listaCategorias) {
            listaCategorias.addEventListener('click', (e) => {
                const btn = e.target.closest('.categoria-btn');
                if (!btn) return;
                this.categoriaActual = btn.dataset.categoria || 'Todos';
                listaCategorias.querySelectorAll('.categoria-btn').forEach(b => {
                    b.classList.toggle('active', b === btn);
                });
                this.cargarProductos();
            });
        }

        // Scroll horizontal cómodo con rueda del ratón en escritorio
        document.querySelectorAll('#tienda .categorias-scroll, #tienda .destacados-scroll').forEach(carrusel => {
            carrusel.addEventListener('wheel', (e) => {
                if (e.deltaY !== 0 && carrusel.scrollWidth > carrusel.clientWidth) {
                    e.preventDefault();
                    carrusel.scrollLeft += e.deltaY;
                }
            }, { passive: false });
        });

        // Delegación para agregar al carrito desde cuadrícula y destacados
        const gridProductos = document.getElementById('gridProductos');
        if (gridProductos) {
            gridProductos.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-agregar-carrito]');
                if (btn) this.agregarAlCarrito(btn);
            });
        }

        const listaDestacados = document.getElementById('listaDestacados');
        if (listaDestacados) {
            listaDestacados.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-agregar-carrito]');
                if (btn) this.agregarAlCarrito(btn);
            });
        }

        const btnAbrirCarrito = document.getElementById('btnAbrirCarrito');
        if (btnAbrirCarrito) {
            btnAbrirCarrito.addEventListener('click', () => {
                this.dibujarCarrito();
                const offcanvasEl = document.getElementById('offcanvasCarrito');
                if (offcanvasEl && window.bootstrap) {
                    bootstrap.Offcanvas.getOrCreateInstance(offcanvasEl).show();
                }
            });
        }

        const listaCarrito = document.getElementById('listaCarrito');
        if (listaCarrito) {
            listaCarrito.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-accion]');
                if (!btn) return;
                const id = btn.dataset.id;
                const accion = btn.dataset.accion;
                if (accion === 'restar') this.quitarDelCarrito(id);
                if (accion === 'sumar') this.incrementarItemCarrito(id);
                if (accion === 'eliminar') this.eliminarDelCarrito(id);
            });
        }

        const btnVaciarCarrito = document.getElementById('btnVaciarCarrito');
        if (btnVaciarCarrito) {
            btnVaciarCarrito.addEventListener('click', () => this.vaciarCarrito());
        }

        const btnConfirmarPedido = document.getElementById('btnConfirmarPedido');
        if (btnConfirmarPedido) {
            btnConfirmarPedido.addEventListener('click', () => this.confirmarPedido());
        }
    }

    // -----------------------------------------------------------------
    // CLIMA (API pública Open-Meteo)
    // -----------------------------------------------------------------

    async obtenerClimaDesdeAPI() {
        const url = 'https://api.open-meteo.com/v1/forecast?latitude=4.6097&longitude=-74.0817&current_weather=true';
        try {
            const respuesta = await fetch(url);
            const datos = await respuesta.json();
            const clima = datos.current_weather;

            const tempEl = document.getElementById('clima-temperatura');
            const vientoEl = document.getElementById('clima-viento');
            const iconoEl = document.getElementById('clima-icono');

            if (tempEl) tempEl.innerText = `${clima.temperature}°C`;
            if (vientoEl) vientoEl.innerText = `Vel. ${clima.windspeed} km/h`;

            let icono = "🌤️";
            if (clima.weathercode >= 51) icono = "🌧️";
            if (clima.weathercode <= 3) icono = "☀️";
            if (iconoEl) iconoEl.innerText = icono;
        } catch (error) {
            console.error("Error conectando a la API:", error);
            const tempEl = document.getElementById('clima-temperatura');
            if (tempEl) tempEl.innerText = "Sin conexión";
        }
    }

    // -----------------------------------------------------------------
    // COMUNICACIÓN CON EL BACKEND (API REST)
    // -----------------------------------------------------------------

    async peticionAPI(ruta, opciones = {}) {
        const config = { headers: { 'Content-Type': 'application/json' }, ...opciones };
        if (config.body && typeof config.body !== 'string') {
            config.body = JSON.stringify(config.body);
        }

        const respuesta = await fetch(`${this.apiUrl}${ruta}`, config);

        let datos = {};
        try {
            datos = await respuesta.json();
        } catch (e) {
            // La respuesta no trae JSON
        }
        return { ok: respuesta.ok, status: respuesta.status, datos };
    }

    // -----------------------------------------------------------------
    // FECHA, HORA Y FASE LUNAR
    // -----------------------------------------------------------------

    actualizarReloj() {
        const h = new Date();
        const horaNum = h.getHours();
        const hh = horaNum.toString().padStart(2, '0');
        const mm = h.getMinutes().toString().padStart(2, '0');

        const reloj = document.getElementById('reloj');
        const fechaH = document.getElementById('fecha-header');
        const saludoEl = document.getElementById('header-saludo');

        if (reloj) reloj.innerHTML = `${hh}<span class="reloj-sep">:</span>${mm}`;

        const opciones = { weekday: 'short', day: 'numeric', month: 'short' };
        if (fechaH) fechaH.innerText = h.toLocaleDateString('es-CO', opciones).replace('.', '');

        let saludo = 'Buenas noches';
        let momento = 'noche';
        if (horaNum >= 5 && horaNum < 12) {
            saludo = 'Buenos días';
            momento = 'manana';
        } else if (horaNum >= 12 && horaNum < 19) {
            saludo = 'Buenas tardes';
            momento = 'tarde';
        }

        if (saludoEl) saludoEl.textContent = saludo;
        if (document.body && document.body.dataset.momento !== momento) {
            document.body.dataset.momento = momento;
        }
    }

    calcularFaseLunar() {
        const fecha = new Date();
        const lp = 2551443;
        const new_moon = new Date(1970, 0, 7, 20, 35, 0);
        const phase = ((fecha.getTime() - new_moon.getTime()) / 1000) % lp;
        const dia = Math.floor(phase / (24 * 3600)) + 1;

        let nom = "Luna Nueva";
        let ico = "🌑";
        if (dia >= 8 && dia < 16) { nom = "Luna Llena"; ico = "🌕"; }

        const iconoLuna = document.getElementById('lunaIcono');
        const nombreLuna = document.getElementById('lunaNombre');

        if (iconoLuna) iconoLuna.innerText = ico;
        if (nombreLuna) nombreLuna.innerText = nom;
    }

    formatearFecha(fecha) {
        const [anio, mes, dia] = String(fecha).split('-');
        return dia ? `${dia}/${mes}/${anio}` : fecha;
    }

    // -----------------------------------------------------------------
    // SESIÓN Y AUTENTICACIÓN
    // -----------------------------------------------------------------

    guardarSesion() {
        try {
            const { id, finca, agricultor } = this.userData;
            localStorage.setItem('cafeProUser', JSON.stringify({ id, finca, agricultor }));
        } catch (e) {
            console.warn('No se pudo guardar en localStorage:', e);
        }
    }

    mostrarError(msg) {
        const el = document.getElementById('auth-error');
        if (el) el.textContent = msg;
    }

    verificarSesion() {
        try {
            const guardado = localStorage.getItem('cafeProUser');
            if (!guardado) return;

            const datos = JSON.parse(guardado);
            if (!datos.id) {
                localStorage.removeItem('cafeProUser');
                return;
            }

            this.userData = {
                id: datos.id,
                finca: datos.finca || '',
                agricultor: datos.agricultor || '',
                registros: []
            };
            if (sessionStorage.getItem('cafeProActiva') === '1') this.mostrarApp();
        } catch (e) {
            console.warn('Datos antiguos inválidos, se reinician.', e);
            localStorage.removeItem('cafeProUser');
        }
    }

    mostrarApp() {
        this.aplicarDatosUsuario();
        const auth = document.getElementById('auth-screen');
        if (auth) { auth.classList.remove('d-flex'); auth.classList.add('d-none'); }
        this.actualizarInterfazFinanciera();
        this.cargarRegistros();
        this.actualizarBadgeCarrito();
        requestAnimationFrame(() => {
            const activa = document.querySelector('.nav-btn.nav-active');
            this.moverIndicadorNav(activa ? activa.getAttribute('data-tab') : 'inicio');
        });
    }

    aplicarDatosUsuario() {
        const f = document.getElementById('header-finca');
        const p = document.getElementById('header-propietario');
        if (f) f.textContent = this.userData.finca || 'Mi Cafetal';
        if (p) p.textContent = this.userData.agricultor || 'Propietario';
    }

    async completarRegistro(e) {
        e.preventDefault();
        this.mostrarError('');

        const agricultor = document.getElementById('reg-agricultor').value.trim();
        const finca = document.getElementById('reg-cafetal').value.trim();
        const clave = document.getElementById('reg-password').value;

        if (!agricultor || !finca || !clave) {
            this.mostrarError('Completa todos los campos.');
            return;
        }
        if (clave.length < 6) {
            this.mostrarError('La contraseña debe tener al menos 6 caracteres.');
            return;
        }

        const boton = e.submitter;
        const textoOriginal = boton ? boton.textContent : '';
        if (boton) {
            boton.disabled = true;
            boton.textContent = 'Conectando... (puede tardar hasta 1 min)';
        }

        try {
            let usuario;

            let resp = await this.peticionAPI('/usuarios/login', {
                method: 'POST',
                body: { nombre_cafetal: finca, password: clave }
            });

            if (resp.ok) {
                usuario = resp.datos.usuario;
            } else if (resp.status === 401) {
                resp = await this.peticionAPI('/usuarios', {
                    method: 'POST',
                    body: { nombre_agricultor: agricultor, nombre_cafetal: finca, password: clave }
                });

                if (resp.ok) {
                    usuario = resp.datos.usuario;
                } else if (resp.status === 409) {
                    this.mostrarError('Cafetal o contraseña incorrectos.');
                    return;
                } else {
                    this.mostrarError(resp.datos.mensaje || 'No se pudo crear la cuenta.');
                    return;
                }
            } else {
                this.mostrarError(resp.datos.mensaje || 'Error del servidor.');
                return;
            }

            this.userData = {
                id: usuario.id,
                finca: usuario.nombre_cafetal,
                agricultor: usuario.nombre_agricultor,
                registros: []
            };
            this.guardarSesion();
            sessionStorage.setItem('cafeProActiva', '1');
            document.getElementById('form-registro-inicial').reset();
            this.mostrarApp();
        } catch (error) {
            console.error('Error de conexión con el backend:', error);
            this.mostrarError('No se pudo conectar con el servidor. Espera unos segundos e inténtalo de nuevo (puede estar despertando).');
        } finally {
            if (boton) {
                boton.disabled = false;
                boton.textContent = textoOriginal;
            }
        }
    }

    cerrarSesion() {
        if (!confirm(`¿Deseas salir del cafetal ${this.userData.finca || ''}?`)) return;

        sessionStorage.removeItem('cafeProActiva');
        localStorage.removeItem('cafeProUser');
        this.userData = { id: null, finca: "", agricultor: "", registros: [] };
        this.categoriaActual = 'Todos';
        this.categoriasCargadas = false;

        const inputBusqueda = document.getElementById('busquedaTienda');
        if (inputBusqueda) inputBusqueda.value = '';

        this.actualizarInterfazFinanciera();
        this.actualizarBadgeCarrito();

        const auth = document.getElementById('auth-screen');
        if (auth) { auth.classList.remove('d-none'); auth.classList.add('d-flex'); }
        this.cambiarTab('inicio');
        document.getElementById('header-finca').textContent = 'MI CAFETAL';
        document.getElementById('header-propietario').textContent = 'Bienvenido';
    }

    // -----------------------------------------------------------------
    // FINANZAS: REGISTROS DE COSECHA
    // -----------------------------------------------------------------

    async cargarRegistros() {
        if (!this.userData.id) return;

        try {
            const resp = await this.peticionAPI(`/registros?usuario_id=${this.userData.id}`);
            if (!resp.ok) throw new Error(resp.datos.mensaje || 'Error al cargar los registros');

            this.userData.registros = resp.datos.map(r => ({
                id: r.id,
                fecha: this.formatearFecha(r.fecha),
                ganancia: r.ganancia,
                kilosSeco: r.kilos_seco,
                kilosCereza: r.kilos_cereza,
                precioVenta: r.precio_venta,
                egresos: r.egresos
            }));
        } catch (error) {
            console.error('No se pudieron cargar los registros:', error);
            this.userData.registros = [];
            alert('No se pudieron cargar tus registros. Verifica que el backend esté encendido.');
        }

        this.actualizarInterfazFinanciera();
    }

    async registrarFinanzas(e) {
        e.preventDefault();

        const kilosSeco = parseFloat(document.getElementById('kilos-seco').value) || 0;
        const kilosCereza = parseFloat(document.getElementById('kilos-cereza').value) || 0;
        const precioManual = parseFloat(document.getElementById('precio-venta-manual').value) || 0;
        const egresos = parseFloat(document.getElementById('egresos-produccion').value) || 0;

        const precioKilo = precioManual > 0
            ? precioManual
            : Math.round(this.precioReferenciaHoy / this.kilosPorCarga);

        const boton = e.submitter;
        if (boton) boton.disabled = true;

        const editando = boton && boton.dataset.editando === 'true';
        const registroId = this.registroEditando?.id;

        const datosRegistro = {
            usuario_id: this.userData.id,
            kilos_seco: kilosSeco,
            kilos_cereza: kilosCereza,
            precio_venta: precioKilo,
            egresos: egresos
        };

        try {
            let resp;
            if (editando && registroId) {
                resp = await this.peticionAPI(`/registros/${registroId}`, {
                    method: 'PUT',
                    body: datosRegistro
                });
            } else {
                resp = await this.peticionAPI('/registros', {
                    method: 'POST',
                    body: datosRegistro
                });
            }

            if (!resp.ok) {
                alert(resp.datos.mensaje || (editando ? 'No se pudo actualizar el registro.' : 'No se pudo guardar el registro.'));
                return;
            }

            await this.cargarRegistros();
            document.getElementById('form-finanzas').reset();

            if (boton) {
                boton.textContent = 'Guardar Registro Real';
                delete boton.dataset.editando;
            }
            this.registroEditando = null;

            alert(editando ? "¡Registro actualizado correctamente!" : "¡Registro guardado correctamente!");
        } catch (error) {
            console.error('Error al guardar/actualizar el registro:', error);
            alert('No se pudo conectar con el servidor. Verifica que el backend esté encendido.');
        } finally {
            if (boton) boton.disabled = false;
        }
    }

    async eliminarRegistro(id) {
        if (!confirm('¿Eliminar este registro? Esta acción no se puede deshacer.')) return;

        try {
            const resp = await this.peticionAPI(`/registros/${id}`, { method: 'DELETE' });
            if (!resp.ok) {
                alert(resp.datos.mensaje || 'No se pudo eliminar el registro.');
                return;
            }
            await this.cargarRegistros();
        } catch (error) {
            console.error('Error al eliminar el registro:', error);
            alert('No se pudo conectar con el servidor. Verifica que el backend esté encendido.');
        }
    }

    async editarRegistro(id) {
        try {
            const registro = this.userData.registros.find(r => r.id == id);
            if (!registro) {
                const resp = await this.peticionAPI(`/registros/${id}`);
                if (!resp.ok) throw new Error('Registro no encontrado');
                const r = resp.datos;
                this.registroEditando = {
                    id: r.id,
                    fecha: this.formatearFecha(r.fecha),
                    kilosSeco: r.kilos_seco,
                    kilosCereza: r.kilos_cereza,
                    precioVenta: r.precio_venta,
                    egresos: r.egresos
                };
            } else {
                this.registroEditando = { ...registro };
            }

            document.getElementById('kilos-seco').value = this.registroEditando.kilosSeco;
            document.getElementById('kilos-cereza').value = this.registroEditando.kilosCereza;
            document.getElementById('precio-venta-manual').value = this.registroEditando.precioVenta;
            document.getElementById('egresos-produccion').value = this.registroEditando.egresos;

            const btnSubmit = document.querySelector('#form-finanzas button[type="submit"]');
            if (btnSubmit) {
                btnSubmit.textContent = 'Actualizar Registro';
                btnSubmit.dataset.editando = 'true';
            }

            this.cambiarTab('calculadora');
        } catch (error) {
            console.error('Error al cargar el registro para editar:', error);
            alert('No se pudo cargar el registro para editar.');
        }
    }

    async actualizarRegistro(id, datos) {
        try {
            const resp = await this.peticionAPI(`/registros/${id}`, {
                method: 'PUT',
                body: datos
            });

            if (!resp.ok) {
                alert(resp.datos.mensaje || 'No se pudo actualizar el registro.');
                return false;
            }
            return true;
        } catch (error) {
            console.error('Error al actualizar el registro:', error);
            alert('No se pudo conectar con el servidor.');
            return false;
        }
    }

    async actualizarCuenta(e) {
        e.preventDefault();

        const errorEl = document.getElementById('cuenta-error');
        if (errorEl) errorEl.textContent = '';

        const nuevoAgricultor = document.getElementById('cuenta-agricultor').value.trim();
        const nuevoCafetal = document.getElementById('cuenta-cafetal').value.trim();
        const passwordActual = document.getElementById('cuenta-password-actual').value;
        const passwordNueva = document.getElementById('cuenta-password-nueva').value;
        const passwordConfirmar = document.getElementById('cuenta-password-confirmar').value;

        if (!nuevoAgricultor || !nuevoCafetal) {
            if (errorEl) errorEl.textContent = 'El nombre del agricultor y del cafetal son obligatorios.';
            return;
        }

        if (passwordNueva || passwordConfirmar || passwordActual) {
            if (!passwordActual) {
                if (errorEl) errorEl.textContent = 'Debes escribir tu contraseña actual para cambiarla.';
                return;
            }
            if (passwordNueva !== passwordConfirmar) {
                if (errorEl) errorEl.textContent = 'Las contraseñas nuevas no coinciden.';
                return;
            }
            if (passwordNueva.length < 6) {
                if (errorEl) errorEl.textContent = 'La nueva contraseña debe tener al menos 6 caracteres.';
                return;
            }
        }

        const boton = e.submitter;
        const textoOriginal = boton ? boton.textContent : '';
        if (boton) {
            boton.disabled = true;
            boton.textContent = 'Guardando...';
        }

        try {
            const body = {
                nombre_agricultor: nuevoAgricultor,
                nombre_cafetal: nuevoCafetal
            };
            if (passwordNueva) body.password = passwordNueva;

            const resp = await this.peticionAPI(`/usuarios/${this.userData.id}`, {
                method: 'PUT',
                body
            });

            if (!resp.ok) {
                if (errorEl) errorEl.textContent = resp.datos.mensaje || 'No se pudo actualizar la cuenta.';
                return;
            }

            this.userData.agricultor = resp.datos.usuario.nombre_agricultor;
            this.userData.finca = resp.datos.usuario.nombre_cafetal;
            this.guardarSesion();
            this.aplicarDatosUsuario();

            document.getElementById('cuenta-password-actual').value = '';
            document.getElementById('cuenta-password-nueva').value = '';
            document.getElementById('cuenta-password-confirmar').value = '';

            alert('¡Cuenta actualizada correctamente!');
        } catch (error) {
            console.error('Error al actualizar la cuenta:', error);
            if (errorEl) errorEl.textContent = 'No se pudo conectar con el servidor.';
        } finally {
            if (boton) {
                boton.disabled = false;
                boton.textContent = textoOriginal;
            }
        }
    }

    async eliminarCuenta() {
        const confirm1 = confirm('⚠️ ADVERTENCIA: Esto eliminará tu cuenta y TODOS tus registros de cosecha permanentemente.\n\n¿Estás completamente seguro?');
        if (!confirm1) return;

        const confirm2 = confirm('Última confirmación: NO hay forma de recuperar los datos después de esto.\n\n¿Eliminar mi cuenta definitivamente?');
        if (!confirm2) return;

        const btnEliminar = document.getElementById('btn-eliminar-cuenta');
        if (btnEliminar) {
            btnEliminar.disabled = true;
            btnEliminar.textContent = 'Eliminando...';
        }

        try {
            const resp = await this.peticionAPI(`/usuarios/${this.userData.id}`, {
                method: 'DELETE'
            });

            if (!resp.ok) {
                alert(resp.datos.mensaje || 'No se pudo eliminar la cuenta.');
                return;
            }

            alert('Tu cuenta ha sido eliminada permanentemente.');
            this.cerrarSesion();
        } catch (error) {
            console.error('Error al eliminar la cuenta:', error);
            alert('No se pudo conectar con el servidor.');
        } finally {
            if (btnEliminar) {
                btnEliminar.disabled = false;
                btnEliminar.textContent = 'Eliminar mi Cuenta Permanentemente';
            }
        }
    }

    actualizarInterfazFinanciera() {
        if (!this.userData.registros) return;

        const total = this.userData.registros.reduce((acc, curr) => acc + (Number(curr.ganancia) || 0), 0);
        const totalDisplay = document.getElementById('ganancia-total-display');
        if (totalDisplay) totalDisplay.innerText = "$" + total.toLocaleString('es-CO');

        const list = document.getElementById('historial-finanzas');
        if (!list) return;

        list.innerHTML = '<h3 class="h6 fw-bold text-uppercase text-muted px-2 mt-3">Historial Detallado de Ganancias</h3>';

        this.userData.registros.forEach(r => {
            const item = document.createElement('div');
            item.className = "card shadow-sm border-0 p-3 small mb-2";

            const colorGanancia = r.ganancia >= 0 ? 'text-success' : 'text-danger';
            const textoCereza = r.kilosCereza > 0 ? ` | ${r.kilosCereza} Kg (Cereza)` : '';

            item.innerHTML = `
                <div class="d-flex justify-content-between align-items-center border-bottom pb-1">
                    <p class="fw-bold text-dark mb-0">${r.fecha}</p>
                    <div class="d-flex align-items-center gap-2">
                        <p class="${colorGanancia} fw-bold mb-0">$${(Number(r.ganancia) || 0).toLocaleString('es-CO')}</p>
                        <button type="button" class="btn btn-outline-success btn-sm py-0 px-2 texto-2xs" data-editar="${r.id}" aria-label="Editar registro del ${r.fecha}">📝</button>
                        <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2 texto-2xs" data-eliminar="${r.id}" aria-label="Eliminar registro del ${r.fecha}">🗑️</button>
                    </div>
                </div>
                <div class="d-flex justify-content-between text-muted text-uppercase texto-3xs mt-2">
                    <span>Kilos procesados:</span>
                    <span class="fw-bold text-dark">${r.kilosSeco} Kg (Seco)${textoCereza}</span>
                </div>
                <div class="d-flex justify-content-between text-muted text-uppercase texto-3xs">
                    <span>Precio de venta (por kilo):</span>
                    <span class="fw-bold text-dark">$${(Number(r.precioVenta) || 0).toLocaleString('es-CO')}</span>
                </div>
                <div class="d-flex justify-content-between text-muted text-uppercase texto-3xs">
                    <span>Egresos:</span>
                    <span class="fw-bold text-danger">-$${(Number(r.egresos) || 0).toLocaleString('es-CO')}</span>
                </div>
            `;
            list.appendChild(item);
        });
    }

    // -----------------------------------------------------------------
    // NAVEGACIÓN ENTRE PANTALLAS
    // -----------------------------------------------------------------

    cambiarTab(id) {
        document.querySelectorAll('.tab-content').forEach(t => {
            t.classList.remove('active', 'd-flex');
            t.classList.add('d-none');
        });

        const pantallaActiva = document.getElementById(id);
        if (pantallaActiva) {
            pantallaActiva.classList.remove('d-none');
            pantallaActiva.classList.add('active', 'd-flex');
        }

        document.querySelectorAll('.nav-btn').forEach(btn => {
            const esActiva = btn.getAttribute('data-tab') === id;
            btn.classList.toggle('nav-active', esActiva);
            if (esActiva) btn.setAttribute('aria-current', 'page');
            else btn.removeAttribute('aria-current');
        });

        this.moverIndicadorNav(id);
        this.actualizarCabeceraSeccion(id, true);

        if (id === 'cuenta') {
            this.cargarDatosCuenta();
        }
        if (id === 'tienda') {
            this.abrirTienda();
        }
    }

    moverIndicadorNav(tabId) {
        const indicator = document.getElementById('nav-indicator');
        const navInner = indicator ? indicator.parentElement : null;
        if (!indicator || !navInner) return;

        const btn = navInner.querySelector(`.nav-btn[data-tab="${tabId}"]`) || navInner.querySelector('.nav-btn.nav-active');
        if (!btn || btn.offsetWidth === 0) return;

        indicator.style.width = `${btn.offsetWidth}px`;
        indicator.style.transform = `translateX(${btn.offsetLeft}px)`;
        indicator.style.opacity = '1';
    }

    actualizarCabeceraSeccion(tabId, animar = true) {
        const info = {
            inicio: { icono: '🏠', texto: 'Inicio · Panel principal' },
            calculadora: { icono: '📊', texto: 'Finanzas · Balance de cosecha' },
            noticias: { icono: '📰', texto: 'Noticias · Actualidad del agro' },
            tienda: { icono: '🛒', texto: 'Tienda · Insumos agrícolas' },
            cuenta: { icono: '👤', texto: 'Cuenta · Perfil y seguridad' }
        }[tabId] || { icono: '☕', texto: 'CaféPro' };

        const iconoEl = document.getElementById('header-seccion-icono');
        const textoEl = document.getElementById('header-seccion-texto');
        const pillEl = iconoEl ? iconoEl.closest('.app-header__seccion') : null;
        const shimmerEl = document.querySelector('.app-header__shimmer');

        if (iconoEl) iconoEl.textContent = info.icono;
        if (textoEl) textoEl.textContent = info.texto;

        if (animar && pillEl) {
            pillEl.classList.remove('seccion-cambio');
            void pillEl.offsetWidth;
            pillEl.classList.add('seccion-cambio');
        }
        if (animar && shimmerEl) {
            shimmerEl.classList.remove('pulse');
            void shimmerEl.offsetWidth;
            shimmerEl.classList.add('pulse');
        }
    }

    cargarDatosCuenta() {
        document.getElementById('cuenta-agricultor').value = this.userData.agricultor || '';
        document.getElementById('cuenta-cafetal').value = this.userData.finca || '';
        document.getElementById('cuenta-password-actual').value = '';
        document.getElementById('cuenta-password-nueva').value = '';
        document.getElementById('cuenta-password-confirmar').value = '';
        const errorEl = document.getElementById('cuenta-error');
        if (errorEl) errorEl.textContent = '';
    }

    // -----------------------------------------------------------------
    // CALENDARIO AGRÍCOLA
    // -----------------------------------------------------------------

    toggleCalendar() {
        const content = document.getElementById('cal-content');
        const icon = document.getElementById('cal-icon');
        const btn = document.getElementById('btn-toggle-calendar');

        if (!content || !icon || !btn) return;

        if (content.classList.contains('d-none')) {
            content.classList.remove('d-none');
            icon.classList.add('rotar-180');
            btn.setAttribute('aria-expanded', 'true');
            this.renderCalendar();
        } else {
            content.classList.add('d-none');
            icon.classList.remove('rotar-180');
            btn.setAttribute('aria-expanded', 'false');
        }
    }

    renderCalendar() {
        const today = new Date();
        const year = today.getFullYear();
        const month = today.getMonth();
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
        const calMesActual = document.getElementById('cal-mes-actual');
        if (calMesActual) calMesActual.innerText = monthNames[month] + " " + year;

        const calDias = document.getElementById('cal-dias');
        if (!calDias) return;

        calDias.innerHTML = '';

        let offset = firstDay === 0 ? 6 : firstDay - 1;
        for (let i = 0; i < offset; i++) {
            calDias.innerHTML += '<div class="cal-col"></div>';
        }

        for (let i = 1; i <= daysInMonth; i++) {
            if (i === today.getDate()) {
                calDias.innerHTML += `<div class="cal-col mb-2"><div class="cal-dia bg-warning text-white rounded d-flex align-items-center justify-content-center mx-auto fw-bold shadow-sm">${i}</div></div>`;
            } else {
                calDias.innerHTML += `<div class="cal-col mb-2"><div class="cal-dia d-flex align-items-center justify-content-center mx-auto text-secondary">${i}</div></div>`;
            }
        }
    }

    // -----------------------------------------------------------------
    // PRECIO DEL CAFÉ
    // -----------------------------------------------------------------

    async cargarPrecioReal() {
        const precioDisp = document.getElementById('precioDisplay');
        const aviso = document.getElementById('precioAviso');
        const icon = document.getElementById('syncIcon');
        if (!precioDisp) return;

        if (icon) icon.classList.add('girando');
        if (aviso) aviso.textContent = 'Consultando el mercado... (la primera vez puede tardar hasta 1 minuto)';
        if (!this.precioCargado) precioDisp.textContent = 'Cargando...';

        try {
            const respuesta = await fetch(`${this.apiUrl}/precio`);
            if (!respuesta.ok) throw new Error(`El servidor respondió ${respuesta.status}`);
            const d = await respuesta.json();
            if (!d || typeof d.precioCarga !== 'number') throw new Error('Respuesta sin precio válido');

            this.precioReferenciaHoy = d.precioCarga;
            this.precioCargado = true;

            precioDisp.textContent = '$' + d.precioCarga.toLocaleString('es-CO');

            let texto;
            if (d.detalle && d.detalle.bolsa && d.detalle.trm) {
                const bolsa = d.detalle.bolsa.centavosPorLibra.toLocaleString('es-CO');
                const trm = d.detalle.trm.valor.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                const hora = new Date(d.actualizado).toLocaleString('es-CO', {
                    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
                });
                texto = `Estimado · Bolsa NY ${bolsa} ¢/lb · TRM $${trm} · ${hora}`;
                if (d.esRespaldo) {
                    texto += ' · ⚠ incluye valores de respaldo (no se pudo consultar el mercado en vivo)';
                }
            } else {
                texto = d.aviso || 'Valor estimado a partir de la bolsa de Nueva York y la TRM.';
            }
            if (aviso) aviso.textContent = texto;
        } catch (error) {
            console.error('No se pudo obtener el precio real:', error);
            precioDisp.textContent = '$' + this.precioReferenciaHoy.toLocaleString('es-CO');
            if (aviso) aviso.textContent = 'Sin conexión con el servidor. Mostrando un precio de referencia.';
        } finally {
            if (icon) icon.classList.remove('girando');
        }
    }

    actualizarPrecioRealTime() {
        return this.cargarPrecioReal();
    }

    // -----------------------------------------------------------------
    // UTILIDADES DE SEGURIDAD Y FORMATO
    // -----------------------------------------------------------------

    escaparHTML(texto) {
        return String(texto ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    enlaceSeguro(url) {
        try {
            const u = new URL(url);
            return (u.protocol === 'https:' || u.protocol === 'http:') ? this.escaparHTML(u.href) : '#';
        } catch (e) {
            return '#';
        }
    }

    formatearCOP(num) {
        const n = Number(num);
        if (!Number.isFinite(n)) return '$0';
        return '$' + n.toLocaleString('es-CO');
    }

    // -----------------------------------------------------------------
    // NOTICIAS
    // -----------------------------------------------------------------

    async cargarNoticias() {
        const contenedor = document.getElementById('contenedor-noticias');
        if (!contenedor) return;

        try {
            const resp = await this.peticionAPI('/noticias');

            if (resp.ok && resp.datos.noticias && resp.datos.noticias.length > 0) {
                contenedor.innerHTML = resp.datos.noticias.map(item => `
                    <div class="card shadow-sm border-0 mb-3">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-center mb-2">
                                <span class="badge bg-success text-uppercase">${this.escaparHTML(item.fuente)}</span>
                                <span class="text-muted texto-3xs">${this.escaparHTML(item.fecha)}</span>
                            </div>
                            <h5 class="h6 fw-bold text-dark mb-2">${this.escaparHTML(item.titulo)}</h5>
                            <a href="${this.enlaceSeguro(item.enlace)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm texto-2xs mt-1">
                                Leer noticia completa ➔
                            </a>
                        </div>
                    </div>
                `).join('');
            } else {
                contenedor.innerHTML = '<p class="text-center text-muted my-4">No hay noticias disponibles en este momento.</p>';
            }
        } catch (error) {
            console.error('Error al cargar noticias:', error);
            contenedor.innerHTML = '<p class="text-center text-muted my-4">No se pudieron sincronizar las noticias en vivo.</p>';
        }
    }

    // -----------------------------------------------------------------
    // TIENDA: COMPRA DE INSUMOS PARA LA FINCA
    // -----------------------------------------------------------------

    abrirTienda() {
        this.mostrarVistaTienda('catalogo');
        this.actualizarBadgeCarrito();
        if (!this.categoriasCargadas) {
            this.cargarCategorias();
        }
        this.cargarProductos();
    }

    mostrarVistaTienda(vista) {
        const vistaCatalogo = document.getElementById('vistaCatalogoTienda');
        const contenedorPedidos = document.getElementById('contenedorPedidos');
        const btnCatalogo = document.getElementById('btnVerCatalogo');
        const btnPedidos = document.getElementById('btnVerMisPedidos');

        const esPedidos = vista === 'pedidos';

        if (vistaCatalogo) vistaCatalogo.classList.toggle('d-none', esPedidos);
        if (contenedorPedidos) contenedorPedidos.classList.toggle('d-none', !esPedidos);

        if (btnCatalogo) {
            btnCatalogo.classList.toggle('btn-accion', !esPedidos);
            btnCatalogo.classList.toggle('btn-outline-secondary', esPedidos);
        }
        if (btnPedidos) {
            btnPedidos.classList.toggle('btn-accion', esPedidos);
            btnPedidos.classList.toggle('btn-outline-secondary', !esPedidos);
        }

        if (esPedidos) {
            this.cargarPedidosUsuario();
        }
    }

    async cargarCategorias() {
        const listaCategorias = document.getElementById('listaCategorias');
        if (!listaCategorias) return;

        try {
            const resp = await this.peticionAPI('/tienda/categorias');
            if (!resp.ok) throw new Error(resp.datos.mensaje || 'Error al cargar categorías');

            const crudas = Array.isArray(resp.datos)
                ? resp.datos
                : (Array.isArray(resp.datos?.categorias) ? resp.datos.categorias : []);

            const unicas = [];
            crudas.forEach(c => {
                const nombre = String(typeof c === 'string' ? c : (c?.categoria || '')).trim();
                if (nombre && nombre.toLowerCase() !== 'todos' && !unicas.includes(nombre)) {
                    unicas.push(nombre);
                }
            });

            const categoriasFinales = ['Todos', ...unicas];
            listaCategorias.innerHTML = categoriasFinales.map(cat => {
                const activa = cat === this.categoriaActual ? ' active' : '';
                const catSegura = this.escaparHTML(cat);
                return `<button type="button" class="categoria-btn${activa}" data-categoria="${catSegura}">${catSegura}</button>`;
            }).join('');

            this.categoriasCargadas = true;
        } catch (error) {
            console.error('Error al cargar categorías:', error);
            this.categoriasCargadas = false;
        }
    }

    async cargarProductos(e) {
        if (e && typeof e.preventDefault === 'function') e.preventDefault();

        const grid = document.getElementById('gridProductos');
        if (!grid) return;

        const query = document.getElementById('busquedaTienda')?.value.trim() || '';
        const params = new URLSearchParams();
        if (this.categoriaActual && this.categoriaActual !== 'Todos') {
            params.set('categoria', this.categoriaActual);
        }
        if (query) {
            params.set('q', query);
        }
        const qs = params.toString();
        const ruta = qs ? `/tienda/productos?${qs}` : '/tienda/productos';

        grid.innerHTML = '<p class="grid-mensaje text-center text-muted my-4 mb-0">Cargando productos...</p>';

        try {
            const resp = await this.peticionAPI(ruta);
            if (!resp.ok) throw new Error(resp.datos.mensaje || 'Error al cargar productos');

            const productos = Array.isArray(resp.datos)
                ? resp.datos
                : (Array.isArray(resp.datos?.productos) ? resp.datos.productos : []);

            this.mostrarProductos(productos);
            this.actualizarFranjaDestacados(productos, query);
        } catch (error) {
            console.error('Error al cargar productos:', error);
            grid.innerHTML = '<p class="grid-mensaje text-center text-danger my-4 mb-0">No se pudieron cargar los productos. Verifica que el servidor esté encendido.</p>';
            const franja = document.getElementById('franjaDestacados');
            if (franja) franja.classList.add('d-none');
        }
    }

    mostrarProductos(productos) {
        const grid = document.getElementById('gridProductos');
        if (!grid) return;

        if (!Array.isArray(productos) || productos.length === 0) {
            grid.innerHTML = '<p class="grid-mensaje text-center text-muted my-4 mb-0">No hay productos con esos filtros.</p>';
            return;
        }

        grid.innerHTML = productos.map(producto => {
            const nombreRaw = String(producto.nombre ?? '');
            const presRaw = String(producto.presentacion ?? '');
            const catRaw = String(producto.categoria ?? '');
            const precioNum = Number(producto.precio_cop) || 0;
            const stockNum = Number(producto.stock_actual) || 0;

            const nombreCorto = nombreRaw.length > 36 ? nombreRaw.slice(0, 36) + '...' : nombreRaw;
            const presCorta = presRaw.length > 26 ? presRaw.slice(0, 26) + '...' : presRaw;
            const sinStock = stockNum <= 0;

            return `
                <article class="producto-card card shadow-sm border-0 h-100">
                    <div class="card-body d-flex flex-column">
                        <div class="mb-2">
                            <span class="badge bg-light text-cafe-oscuro border texto-2xs fw-bold text-uppercase">
                                ${this.escaparHTML(catRaw)}
                            </span>
                        </div>
                        <h5 class="card-title fw-bold text-dark mb-1" title="${this.escaparHTML(nombreRaw)}">
                            ${this.escaparHTML(nombreCorto)}
                        </h5>
                        <p class="card-text text-muted mb-3" title="${this.escaparHTML(presRaw)}">
                            ${this.escaparHTML(presCorta)}
                        </p>
                        <div class="mt-auto">
                            <div class="d-flex justify-content-between align-items-baseline flex-wrap gap-1 mb-2">
                                <span class="fw-bold text-cafe-oscuro">${this.formatearCOP(precioNum)}</span>
                                <span class="texto-2xs ${sinStock ? 'text-danger fw-bold' : 'text-muted'}">
                                    ${sinStock ? 'Sin stock' : `Stock: ${stockNum}`}
                                </span>
                            </div>
                            <button
                                type="button"
                                class="btn btn-accion btn-sm w-100 py-2"
                                data-agregar-carrito="1"
                                data-id="${Number(producto.id)}"
                                data-nombre="${this.escaparHTML(nombreRaw)}"
                                data-precio="${precioNum}"
                                data-stock="${stockNum}"
                                ${sinStock ? 'disabled' : ''}>
                                ${sinStock ? 'Agotado' : 'Agregar al carrito'}
                            </button>
                        </div>
                    </div>
                </article>`;
        }).join('');
    }

    actualizarFranjaDestacados(productos, query = '') {
        const franja = document.getElementById('franjaDestacados');
        const contenedor = document.getElementById('listaDestacados');
        if (!franja || !contenedor) return;

        if (query || (this.categoriaActual && this.categoriaActual !== 'Todos')) {
            franja.classList.add('d-none');
            return;
        }

        const destacados = Array.isArray(productos)
            ? productos.filter(p => Number(p.stock_actual) > 0).slice(0, 5)
            : [];

        if (destacados.length === 0) {
            franja.classList.add('d-none');
            return;
        }

        franja.classList.remove('d-none');
        contenedor.innerHTML = destacados.map(producto => {
            const nombreRaw = String(producto.nombre ?? '');
            const catRaw = String(producto.categoria ?? '');
            const precioNum = Number(producto.precio_cop) || 0;
            const stockNum = Number(producto.stock_actual) || 0;
            const nombreCorto = nombreRaw.length > 24 ? nombreRaw.slice(0, 24) + '...' : nombreRaw;

            return `
                <div class="producto-destacado card shadow-sm border">
                    <div class="card-body p-2 d-flex flex-column">
                        <span class="badge bg-light text-cafe-oscuro border texto-3xs fw-bold text-uppercase align-self-start mb-1">
                            ${this.escaparHTML(catRaw)}
                        </span>
                        <h6 class="fw-bold text-dark small mb-1" title="${this.escaparHTML(nombreRaw)}">
                            ${this.escaparHTML(nombreCorto)}
                        </h6>
                        <p class="fw-bold text-cafe-oscuro small mb-0">${this.formatearCOP(precioNum)}</p>
                        <small class="text-success texto-3xs mb-2">Stock: ${stockNum}</small>
                        <button
                            type="button"
                            class="btn btn-accion btn-sm w-100 py-1 mt-auto"
                            data-agregar-carrito="1"
                            data-id="${Number(producto.id)}"
                            data-nombre="${this.escaparHTML(nombreRaw)}"
                            data-precio="${precioNum}"
                            data-stock="${stockNum}">
                            Agregar
                        </button>
                    </div>
                </div>`;
        }).join('');
    }

    // -----------------------------------------------------------------
    // CARRITO DE COMPRAS (localStorage por usuario)
    // -----------------------------------------------------------------

    claveCarrito() {
        return this.userData.id ? `carritoTienda_${this.userData.id}` : 'carritoTienda_anon';
    }

    obtenerCarrito() {
        try {
            const guardado = localStorage.getItem(this.claveCarrito());
            if (!guardado) return [];
            const carrito = JSON.parse(guardado);
            if (!Array.isArray(carrito)) return [];
            return carrito.filter(item => item && item.producto_id && Number(item.cantidad) > 0);
        } catch (e) {
            console.warn('Carrito corrupto, se reinicia:', e);
            return [];
        }
    }

    guardarCarrito(carrito) {
        try {
            localStorage.setItem(this.claveCarrito(), JSON.stringify(carrito));
        } catch (e) {
            console.warn('No se pudo guardar el carrito en localStorage:', e);
        }
        this.actualizarBadgeCarrito(carrito);
    }

    actualizarBadgeCarrito(carritoActual) {
        const carrito = Array.isArray(carritoActual) ? carritoActual : this.obtenerCarrito();
        const totalUnidades = carrito.reduce((acc, item) => acc + (Number(item.cantidad) || 0), 0);

        const badge = document.getElementById('badgeCarrito');
        if (badge) badge.textContent = totalUnidades;

        const navBadge = document.getElementById('navBadgeCarrito');
        if (navBadge) {
            const anterior = Number(navBadge.textContent) || 0;
            navBadge.textContent = totalUnidades;
            navBadge.classList.toggle('d-none', totalUnidades <= 0);
            if (totalUnidades > anterior) {
                navBadge.classList.remove('badge-pop');
                void navBadge.offsetWidth;
                navBadge.classList.add('badge-pop');
            }
        }
    }

    agregarAlCarrito(btn) {
        if (!btn) return;
        const productoId = Number(btn.dataset.id);
        const productoNombre = btn.dataset.nombre || 'Producto';
        const productoPrecio = Number(btn.dataset.precio) || 0;
        const productoStock = Number(btn.dataset.stock) || 0;

        if (!productoId) return;
        if (productoStock < 1) {
            alert('Producto sin stock disponible.');
            return;
        }

        const carrito = this.obtenerCarrito();
        const indice = carrito.findIndex(item => Number(item.producto_id) === productoId);

        if (indice >= 0) {
            const nuevaCantidad = Number(carrito[indice].cantidad) + 1;
            if (nuevaCantidad > productoStock) {
                alert(`Stock insuficiente: solo quedan ${productoStock} unidad(es) disponible(s).`);
                return;
            }
            carrito[indice].cantidad = nuevaCantidad;
            carrito[indice].stock_actual = productoStock;
        } else {
            carrito.push({
                producto_id: productoId,
                nombre: productoNombre,
                precio_cop: productoPrecio,
                stock_actual: productoStock,
                cantidad: 1
            });
        }

        this.guardarCarrito(carrito);
        this.dibujarCarrito();

        const textoOriginal = btn.textContent;
        btn.textContent = '✓ Agregado';
        btn.disabled = true;
        setTimeout(() => {
            btn.textContent = textoOriginal;
            btn.disabled = false;
        }, 700);
    }

    incrementarItemCarrito(productoId) {
        const idNum = Number(productoId);
        const carrito = this.obtenerCarrito();
        const indice = carrito.findIndex(item => Number(item.producto_id) === idNum);
        if (indice < 0) return;

        const maxStock = Number(carrito[indice].stock_actual);
        const nuevaCantidad = Number(carrito[indice].cantidad) + 1;
        if (Number.isFinite(maxStock) && maxStock > 0 && nuevaCantidad > maxStock) {
            alert(`Stock insuficiente: solo quedan ${maxStock} unidad(es) disponible(s).`);
            return;
        }
        carrito[indice].cantidad = nuevaCantidad;
        this.guardarCarrito(carrito);
        this.dibujarCarrito();
    }

    quitarDelCarrito(productoId) {
        const idNum = Number(productoId);
        const carrito = this.obtenerCarrito();
        const indice = carrito.findIndex(item => Number(item.producto_id) === idNum);
        if (indice < 0) return;

        if (carrito[indice].cantidad > 1) {
            carrito[indice].cantidad--;
        } else {
            carrito.splice(indice, 1);
        }
        this.guardarCarrito(carrito);
        this.dibujarCarrito();
    }

    eliminarDelCarrito(productoId) {
        const idNum = Number(productoId);
        const carrito = this.obtenerCarrito().filter(item => Number(item.producto_id) !== idNum);
        this.guardarCarrito(carrito);
        this.dibujarCarrito();
    }

    limpiarCarritoSinConfirmar() {
        this.guardarCarrito([]);
        this.dibujarCarrito();
    }

    vaciarCarrito() {
        if (this.obtenerCarrito().length === 0) return;
        if (!confirm('¿Vaciar todo el carrito de compras?')) return;
        this.limpiarCarritoSinConfirmar();
    }

    dibujarCarrito() {
        const carrito = this.obtenerCarrito();
        const listaCarrito = document.getElementById('listaCarrito');
        const totalEl = document.getElementById('totalCarrito');

        if (!listaCarrito || !totalEl) return;

        if (carrito.length === 0) {
            listaCarrito.innerHTML = '<p class="text-center text-muted py-4 mb-0">Tu carrito está vacío.</p>';
            totalEl.textContent = '$0';
            return;
        }

        const total = carrito.reduce((acc, item) => acc + ((Number(item.precio_cop) || 0) * (Number(item.cantidad) || 0)), 0);
        totalEl.textContent = this.formatearCOP(total);

        listaCarrito.innerHTML = carrito.map(item => {
            const precio = Number(item.precio_cop) || 0;
            const cantidad = Number(item.cantidad) || 0;
            const subtotal = precio * cantidad;

            return `
                <div class="border-bottom pb-2 mb-2">
                    <div class="d-flex justify-content-between align-items-start gap-2">
                        <div>
                            <div class="fw-bold text-dark small">${this.escaparHTML(item.nombre)}</div>
                            <div class="texto-3xs text-muted">${cantidad} × ${this.formatearCOP(precio)} = <strong>${this.formatearCOP(subtotal)}</strong></div>
                        </div>
                        <div class="d-flex align-items-center gap-1 flex-shrink-0">
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" data-id="${Number(item.producto_id)}" data-accion="restar" aria-label="Restar una unidad">−</button>
                            <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" data-id="${Number(item.producto_id)}" data-accion="sumar" aria-label="Sumar una unidad">+</button>
                            <button type="button" class="btn btn-outline-danger btn-sm py-0 px-2" data-id="${Number(item.producto_id)}" data-accion="eliminar" aria-label="Eliminar producto">×</button>
                        </div>
                    </div>
                </div>`;
        }).join('');
    }

    async confirmarPedido() {
        const carrito = this.obtenerCarrito();
        if (carrito.length === 0) {
            alert('Tu carrito está vacío. Agrega productos antes de confirmar.');
            return;
        }
        if (!this.userData.id) {
            alert('Debes iniciar sesión para confirmar un pedido.');
            return;
        }

        const formaPago = document.querySelector('input[name="pago"]:checked')?.value || 'contraentrega';
        const dirInput = document.getElementById('direccionEntrega');
        const direccionEntrega = dirInput ? dirInput.value.trim() : '';
        const totalEstimado = carrito.reduce((acc, i) => acc + ((Number(i.precio_cop) || 0) * (Number(i.cantidad) || 0)), 0);
        const etiquetaPago = formaPago === 'transferencia_simulada' ? 'Transferencia simulada' : 'Contraentrega';

        if (!confirm(`¿Confirmar pedido por ${this.formatearCOP(totalEstimado)} COP?\nForma de pago: ${etiquetaPago}`)) return;

        const btnConfirmar = document.getElementById('btnConfirmarPedido');
        const textoOriginal = btnConfirmar ? btnConfirmar.textContent : '';
        if (btnConfirmar) {
            btnConfirmar.disabled = true;
            btnConfirmar.textContent = 'Procesando...';
        }

        try {
            const resp = await this.peticionAPI('/tienda/pedido', {
                method: 'POST',
                body: {
                    usuario_id: this.userData.id,
                    items: carrito.map(i => ({
                        producto_id: Number(i.producto_id),
                        cantidad: Number(i.cantidad)
                    })),
                    forma_pago: formaPago,
                    direccion_entrega: direccionEntrega
                }
            });

            if (!resp.ok) {
                alert(resp.datos.mensaje || 'No se pudo crear el pedido. Inténtalo de nuevo.');
                return;
            }

            const pedido = resp.datos?.pedido || resp.datos || {};
            const items = Array.isArray(pedido.items) ? pedido.items : carrito;
            const totalFinal = pedido.total_cop ?? totalEstimado;

            const listaItemsHTML = items.map(item => {
                const nombre = item.nombre || item.producto_nombre || 'Producto';
                const cant = Number(item.cantidad) || 0;
                const sub = item.subtotal_cop ?? ((Number(item.precio_cop) || 0) * cant);
                return `<li class="d-flex justify-content-between gap-2 py-1 border-bottom">
                    <span>${this.escaparHTML(nombre)} × ${cant}</span>
                    <strong>${this.formatearCOP(sub)}</strong>
                </li>`;
            }).join('');

            const comprobanteBody = document.getElementById('comprobanteBody');
            if (comprobanteBody) {
                comprobanteBody.innerHTML = `
                    <p class="fw-bold text-cafe-oscuro mb-1">Pedido #${this.escaparHTML(pedido.id ?? '—')}</p>
                    <p class="small text-muted mb-1">Fecha: ${new Date().toLocaleDateString('es-CO')}</p>
                    <p class="small text-muted mb-3">Agricultor: ${this.escaparHTML(this.userData.agricultor || 'N/A')}</p>
                    <ul class="list-unstyled small mb-3">${listaItemsHTML}</ul>
                    <div class="d-flex justify-content-between fw-bold text-success mb-1">
                        <span>Total</span>
                        <span>${this.formatearCOP(totalFinal)}</span>
                    </div>
                    <p class="text-muted small mb-0">Forma de pago: ${this.escaparHTML(pedido.forma_pago || etiquetaPago)}</p>
                    ${pedido.estado ? `<p class="text-muted small mb-0">Estado: ${this.escaparHTML(pedido.estado)}</p>` : ''}
                `;
            }

            if (window.bootstrap) {
                const offcanvasEl = document.getElementById('offcanvasCarrito');
                if (offcanvasEl) {
                    const inst = bootstrap.Offcanvas.getInstance(offcanvasEl);
                    if (inst) inst.hide();
                }
                const modalEl = document.getElementById('modalComprobante');
                if (modalEl) {
                    bootstrap.Modal.getOrCreateInstance(modalEl).show();
                }
            }

            if (dirInput) dirInput.value = '';
            this.limpiarCarritoSinConfirmar();
            this.cargarProductos();
        } catch (error) {
            console.error('Error al confirmar pedido:', error);
            alert('No se pudo conectar con el servidor. Verifica que el backend esté encendido.');
        } finally {
            if (btnConfirmar) {
                btnConfirmar.disabled = false;
                btnConfirmar.textContent = textoOriginal;
            }
        }
    }

    async cargarPedidosUsuario() {
        const contenedor = document.getElementById('contenedorPedidos');
        if (!contenedor || !this.userData.id) return;

        contenedor.innerHTML = '<p class="text-center text-muted my-4">Cargando tus pedidos...</p>';

        try {
            const resp = await this.peticionAPI(`/tienda/pedidos?usuario_id=${this.userData.id}`);
            if (!resp.ok) throw new Error(resp.datos.mensaje || 'Error al cargar pedidos');

            const pedidos = Array.isArray(resp.datos)
                ? resp.datos
                : (Array.isArray(resp.datos?.pedidos) ? resp.datos.pedidos : []);

            this.mostrarHistorialPedidos(pedidos);
        } catch (error) {
            console.error('Error al cargar pedidos del usuario:', error);
            contenedor.innerHTML = '<p class="text-center text-danger my-4">No se pudieron cargar tus pedidos. Verifica que el backend esté encendido.</p>';
        }
    }

    mostrarHistorialPedidos(pedidos) {
        const contenedor = document.getElementById('contenedorPedidos');
        if (!contenedor) return;

        if (!Array.isArray(pedidos) || pedidos.length === 0) {
            contenedor.innerHTML = '<div class="card shadow-sm border-0"><div class="card-body text-center text-muted py-4">Aún no has realizado ningún pedido.</div></div>';
            return;
        }

        const tarjetas = pedidos.map(pedido => {
            const fechaObj = pedido.fecha_pedido ? new Date(pedido.fecha_pedido) : null;
            const fecha = (fechaObj && !isNaN(fechaObj.getTime()))
                ? fechaObj.toLocaleDateString('es-CO')
                : String(pedido.fecha_pedido || '');
            const total = Number(pedido.total_cop) || 0;

            let items = [];
            if (Array.isArray(pedido.items)) {
                items = pedido.items;
            } else if (typeof pedido.items === 'string') {
                try { items = JSON.parse(pedido.items); } catch (e) { items = []; }
            }
            items = Array.isArray(items)
                ? items.filter(it => it && (it.nombre || it.producto_nombre || it.cantidad))
                : [];

            const itemsHTML = items.length > 0
                ? items.map(item => `${this.escaparHTML(item.nombre || item.producto_nombre || 'Producto')} × ${Number(item.cantidad) || 0}`).join(', ')
                : 'Sin productos';

            const etiquetaPago = pedido.forma_pago === 'transferencia_simulada'
                ? 'Transferencia simulada'
                : (pedido.forma_pago || 'Contraentrega');

            return `
                <div class="card shadow-sm border-0 mb-3">
                    <div class="card-body">
                        <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                            <div>
                                <h5 class="h6 fw-bold text-cafe-oscuro mb-1">Pedido #${this.escaparHTML(pedido.id)}</h5>
                                <p class="texto-3xs text-muted mb-0">${this.escaparHTML(fecha)} · ${this.escaparHTML(etiquetaPago)}</p>
                            </div>
                            <div class="text-end">
                                <p class="fw-bold text-success mb-1">${this.formatearCOP(total)}</p>
                                ${pedido.estado ? `<span class="badge bg-light text-dark border texto-3xs text-uppercase">${this.escaparHTML(pedido.estado)}</span>` : ''}
                            </div>
                        </div>
                        <p class="small text-muted mb-0">${itemsHTML}</p>
                    </div>
                </div>`;
        }).join('');

        contenedor.innerHTML = `<h3 class="h6 fw-bold text-uppercase text-muted mb-3">Historial de pedidos</h3>${tarjetas}`;
    }

    buscarConDebounce(callback, espera = 300) {
        let timer;
        return () => {
            clearTimeout(timer);
            timer = setTimeout(() => callback(), espera);
        };
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new GestorCafePro();
});
