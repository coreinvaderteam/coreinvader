// ============================================================
// COREINVADERS — Frontend JavaScript (GitHub Pages Edition)
// ============================================================

/**
 * CONFIGURACIÓN DE CONEXIÓN CON GOOGLE APPS SCRIPT
 * -------------------------------------------------------------
 * URL de tu aplicación web de Google Apps Script:
 */
const GOOGLE_SCRIPT_API_URL = "https://script.google.com/macros/s/AKfycby4fH0H1GLJLqzkXmIVqcjgp16ii19DOYmPmNhioWTA5WqVgr7IJaAh1aLzgvcq6UnOIQ/exec";

// ---- ADAPTADOR / POLYFILL PARA GOOGLE.SCRIPT.RUN ----
(function () {
    // Si ya existe la implementación nativa dentro de Google Apps Script Web App, no sobreescribir
    if (typeof window !== 'undefined' && window.google && window.google.script && window.google.script.run && typeof window.google.script.run.withSuccessHandler === 'function') {
        return;
    }

    if (typeof window.google === 'undefined') {
        window.google = {};
    }
    if (!window.google.script) {
        window.google.script = {};
    }

    function createGoogleScriptRunner() {
        let onSuccess = () => { };
        let onFailure = (err) => {
            console.error('[API Error]', err);
            if (typeof showToast === 'function') {
                showToast(err.message || 'Error de conexión', 'error');
            }
        };

        const runner = {
            withSuccessHandler(fn) {
                onSuccess = fn;
                return runnerProxy;
            },
            withFailureHandler(fn) {
                onFailure = fn;
                return runnerProxy;
            }
        };

        const runnerProxy = new Proxy(runner, {
            get(target, prop) {
                if (prop in target) {
                    return target[prop];
                }
                return function (...args) {
                    if (!GOOGLE_SCRIPT_API_URL || GOOGLE_SCRIPT_API_URL.includes("PEGA_AQUI")) {
                        console.warn('[CoreInvaders] GOOGLE_SCRIPT_API_URL no está configurada para llamar a: ' + String(prop));
                        return;
                    }

                    const actionStr = String(prop);
                    const serializedArgs = JSON.stringify(args);
                    const PROTECTED_ADMIN_ACTIONS = new Set([
                        'crearTorneo', 'editarTorneo', 'cambiarEstadoTorneo', 'eliminarTorneo',
                        'realizarSorteo', 'setModalidadClase1v1', 'asignarHoraPartido', 'setMatchResult',
                        'eliminarFixture', 'enviarComunicadoTorneo', 'instalarTriggerRecordatorios',
                        'crearNoticia', 'editarNoticia', 'eliminarNoticia', 'addBanner', 'toggleBanner',
                        'deleteBanner', 'getClanRegistros', 'responderSolicitudClan', 'getUsuariosAdmin',
                        'crearUsuarioModerador', 'cambiarRolUsuario', 'eliminarUsuarioAdmin',
                        'saveAllConfig', 'setConfig', 'enviarNotificacionAdminApp'
                    ]);
                    let authToken = '';
                    try {
                        if (typeof currentUser !== 'undefined' && currentUser && currentUser.adminToken) {
                            authToken = String(currentUser.adminToken);
                        } else if (typeof adminInfo !== 'undefined' && adminInfo && adminInfo.adminToken) {
                            authToken = String(adminInfo.adminToken);
                        } else {
                            const rawUser = localStorage.getItem('coreinvaders_user');
                            if (rawUser) {
                                const parsedUser = JSON.parse(rawUser);
                                if (parsedUser && parsedUser.adminToken) authToken = String(parsedUser.adminToken);
                            }
                        }
                    } catch (eTok) {}

                    const isProtectedAction = PROTECTED_ADMIN_ACTIONS.has(actionStr);
                    const usePost = isProtectedAction || actionStr === 'saveAllConfig' || serializedArgs.length > 1200;

                    const fetchPromise = usePost
                        ? fetch(GOOGLE_SCRIPT_API_URL, {
                            method: 'POST',
                            mode: 'cors',
                            cache: 'no-store',
                            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                            body: JSON.stringify({
                                action: actionStr,
                                args: args,
                                authToken: isProtectedAction ? authToken : ''
                            })
                        })
                        : (() => {
                            const params = new URLSearchParams();
                            params.append('action', actionStr);
                            params.append('args', serializedArgs);
                            params.append('_t', String(Date.now()));
                            return fetch(GOOGLE_SCRIPT_API_URL + '?' + params.toString(), {
                                method: 'GET',
                                mode: 'cors',
                                cache: 'no-store'
                            });
                        })();

                    fetchPromise
                        .then(response => {
                            if (!response.ok) {
                                throw new Error('HTTP ' + response.status + ': ' + response.statusText);
                            }
                            return response.json();
                        })
                        .then(data => {
                            if (data && data.error) {
                                if (data.authRequired) {
                                    try {
                                        if (typeof currentUser !== 'undefined' && currentUser && currentUser.adminToken) {
                                            delete currentUser.adminToken;
                                            localStorage.setItem('coreinvaders_user', JSON.stringify(currentUser));
                                        }
                                        if (typeof adminInfo !== 'undefined' && adminInfo && adminInfo.adminToken) {
                                            delete adminInfo.adminToken;
                                        }
                                    } catch (eClr) {}
                                }
                                onFailure(new Error(data.error));
                                if (data.authRequired && typeof openUserAuthModal === 'function') {
                                    openUserAuthModal(() => {
                                        if (typeof isAdmin !== 'undefined' && isAdmin && typeof showSection === 'function') {
                                            showSection('admin');
                                        }
                                    }, 'login');
                                }
                            } else {
                                onSuccess(data);
                            }
                        })
                        .catch(err => {
                            onFailure(err);
                        });
                };
            }
        });

        return runnerProxy;
    }

    window.google.script.run = new Proxy({}, {
        get(target, prop) {
            const runner = createGoogleScriptRunner();
            return runner[prop];
        }
    });
})();

// ---- GLOBAL COMPACT GIF LOADER PARA TODAS LAS ACCIONES ----
const OFFICIAL_LOADING_GIF_URL = (typeof location !== 'undefined' && location.hostname === 'appassets.androidplatform.net')
    ? 'loading_logo.gif'
    : 'https://raw.githubusercontent.com/coreinvaderteam/coreinvader/refs/heads/main/logo%20gif%20de%20carga.gif';

let _activeLoaderCount = 0;
let _loaderSafetyTimer = null;

function showGlobalLoader(label) {
    _activeLoaderCount++;
    const overlay = document.getElementById('globalLoadingOverlay');
    const txt = document.getElementById('globalLoadingText');
    const img = document.getElementById('globalLoadingImg');
    if (img && img.getAttribute('src') !== OFFICIAL_LOADING_GIF_URL) {
        img.src = OFFICIAL_LOADING_GIF_URL;
    }
    if (txt) txt.textContent = label || 'Cargando...';
    if (overlay) {
        overlay.classList.add('active');
        overlay.setAttribute('aria-hidden', 'false');
    }
    if (_loaderSafetyTimer) clearTimeout(_loaderSafetyTimer);
    _loaderSafetyTimer = setTimeout(() => {
        _activeLoaderCount = 0;
        const ov = document.getElementById('globalLoadingOverlay');
        if (ov) {
            ov.classList.remove('active');
            ov.setAttribute('aria-hidden', 'true');
        }
    }, 30000);
}

function hideGlobalLoader() {
    _activeLoaderCount = Math.max(0, _activeLoaderCount - 1);
    if (_activeLoaderCount === 0) {
        if (_loaderSafetyTimer) {
            clearTimeout(_loaderSafetyTimer);
            _loaderSafetyTimer = null;
        }
        const overlay = document.getElementById('globalLoadingOverlay');
        if (overlay) {
            overlay.classList.remove('active');
            overlay.setAttribute('aria-hidden', 'true');
        }
    }
}

(function () {
    if (typeof window === 'undefined' || !window.google || !window.google.script || !window.google.script.run || window.google.script.run.__loaderWrapped) {
        return;
    }
    const baseRun = window.google.script.run;
    const SILENT_API_ACTIONS = new Set([
        'getChatMessages',
        'getUsuarioPerfil',
        'registrarDispositivoApp',
        'getNotificacionesAppUsuario'
    ]);
    const ACTION_LOADING_LABELS = {
        loginUsuario: 'Iniciando sesión...',
        loginAdmin: 'Iniciando sesión...',
        iniciarRegistroCorreo: 'Enviando PIN...',
        completarRegistroCorreo: 'Creando cuenta...',
        solicitarCodigoSeguridadPerfil: 'Enviando código...',
        actualizarPerfilUsuario: 'Guardando perfil...',
        solicitarPinRecuperacionPassword: 'Enviando PIN...',
        verificarPinRecuperacion: 'Validando PIN...',
        restablecerPasswordConPin: 'Cambiando contraseña...',
        getJugadoresDisponiblesTorneo: 'Cargando jugadores...',
        registrarEquipoRegistrados: 'Inscribiendo equipo...',
        iniciarVerificacionRegistro: 'Enviando verificación...',
        reenviarPinRegistro: 'Reenviando PIN...',
        registrarEnTorneo: 'Registrando en torneo...',
        crearTorneo: 'Creando torneo...',
        editarTorneo: 'Guardando torneo...',
        eliminarTorneo: 'Eliminando torneo...',
        cambiarEstadoTorneo: 'Actualizando estado...',
        realizarSorteo: 'Generando sorteo...',
        eliminarFixture: 'Eliminando fixture...',
        asignarHoraPartido: 'Guardando horario...',
        setModalidadClase1v1: 'Guardando modalidad...',
        setMatchResult: 'Guardando marcador...',
        instalarTriggerRecordatorios: 'Configurando alertas...',
        enviarComunicadoTorneo: 'Enviando comunicado...',
        enviarNotificacionAdminApp: 'Enviando notificación...',
        crearUsuarioModerador: 'Creando usuario...',
        cambiarRolUsuario: 'Actualizando rol...',
        eliminarUsuarioAdmin: 'Eliminando usuario...',
        setConfig: 'Guardando cambios...',
        saveAllConfig: 'Guardando configuración...',
        crearNoticia: 'Publicando noticia...',
        editarNoticia: 'Guardando noticia...',
        eliminarNoticia: 'Eliminando noticia...',
        addBanner: 'Guardando banner...',
        toggleBanner: 'Actualizando banner...',
        deleteBanner: 'Eliminando banner...',
        registrarClan: 'Enviando solicitud...',
        responderSolicitudClan: 'Procesando solicitud...',
        sendChatMessage: 'Enviando mensaje...',
        getTorneos: 'Cargando torneos...',
        getTorneoById: 'Cargando torneo...',
        getFixture: 'Cargando enfrentamientos...',
        getRegistrosTorneo: 'Cargando inscritos...',
        getHistorialTorneos: 'Cargando historial...',
        getUsuariosAdmin: 'Cargando usuarios...'
    };

    function wrapChain(state, isSilent) {
        return new Proxy({}, {
            get(_, prop) {
                if (prop === '__loaderWrapped') return true;
                if (prop === 'withSuccessHandler') {
                    return fn => wrapChain({ ...state, onSuccess: fn }, isSilent);
                }
                if (prop === 'withFailureHandler') {
                    return fn => wrapChain({ ...state, onFailure: fn }, isSilent);
                }
                if (prop === 'withUserObject') {
                    return obj => wrapChain({ ...state, hasUserObj: true, userObj: obj }, isSilent);
                }
                return function (...args) {
                    const actionName = String(prop);
                    const silentCall = isSilent || SILENT_API_ACTIONS.has(actionName);
                    let done = false;
                    const finish = () => {
                        if (done) return;
                        done = true;
                        if (!silentCall) hideGlobalLoader();
                    };
                    if (!silentCall) {
                        showGlobalLoader(ACTION_LOADING_LABELS[actionName] || 'Cargando...');
                    }
                    let runner = baseRun;
                    if (state.hasUserObj && typeof runner.withUserObject === 'function') {
                        runner = runner.withUserObject(state.userObj);
                    }
                    runner = runner.withSuccessHandler(function (res, userObj) {
                        finish();
                        if (typeof state.onSuccess === 'function') state.onSuccess(res, userObj);
                    });
                    runner = runner.withFailureHandler(function (err, userObj) {
                        finish();
                        if (typeof state.onFailure === 'function') state.onFailure(err, userObj);
                        else if (typeof showToast === 'function') showToast((err && err.message) || 'Error de conexión', 'error');
                    });
                    try {
                        return runner[prop](...args);
                    } catch (callErr) {
                        finish();
                        throw callErr;
                    }
                };
            }
        });
    }

    window.google.script.run = new Proxy({}, {
        get(_, prop) {
            if (prop === '__loaderWrapped') return true;
            const silentNow = Boolean(window._silentNextApiCall);
            window._silentNextApiCall = false;
            return wrapChain({ onSuccess: null, onFailure: null, hasUserObj: false, userObj: undefined }, silentNow)[prop];
        }
    });
})();

// ============================================================
// COREINVADERS — Frontend JavaScript
// ============================================================

let isAdmin = false;
let adminInfo = null;
let adminRol = 'admin'; // 'admin' | 'moderador'
let currentUser = null;
let pendingAuthAction = null;
let currentSection = 'inicio';
let previousSection = 'historial';
let countdownIntervals = [];
let chatRefreshInterval = null;
let torneoAutoRefreshInterval = null;

function _playAndroidSound(kind) {
    try {
        if (window.CoreAndroid && typeof window.CoreAndroid.playUiSound === 'function') {
            window.CoreAndroid.playUiSound(String(kind || 'click'));
        }
    } catch (e) {}
}

function _initAndroidUiSounds() {
    if (!window.CoreAndroid || typeof window.CoreAndroid.playUiSound !== 'function') return;
    if (window.__androidSoundsBound) return;
    window.__androidSoundsBound = true;

    let lastClickSoundAt = 0;
    document.addEventListener('click', ev => {
        const clickable = ev.target && ev.target.closest
            ? ev.target.closest('button, a, [role="button"], [onclick], .btn, .nav-link-btn, .bottom-nav-btn, .admin-nav-item, .tournament-card, .news-card, .player-picker-row, .auth-mode-tab, .password-eye-btn, .forgot-link-btn, select, input[type="checkbox"], input[type="radio"], label')
            : null;
        if (clickable) {
            const now = Date.now();
            if (now - lastClickSoundAt > 55) {
                lastClickSoundAt = now;
                _playAndroidSound('click');
            }
        }
    }, true);

    let lastScrollSoundAt = 0;
    let lastWindowScrollY = window.scrollY || 0;
    const scrollPositions = typeof WeakMap === 'function' ? new WeakMap() : null;

    document.addEventListener('scroll', ev => {
        const now = Date.now();
        if (now - lastScrollSoundAt < 280) return;

        let movedEnough = false;
        const target = ev.target;
        if (!target || target === document || target === document.documentElement || target === document.body) {
            const currY = window.scrollY || document.documentElement.scrollTop || 0;
            if (Math.abs(currY - lastWindowScrollY) > 75) {
                lastWindowScrollY = currY;
                movedEnough = true;
            }
        } else if (scrollPositions && target instanceof Element) {
            const prev = scrollPositions.get(target) || { top: 0, left: 0 };
            const top = target.scrollTop || 0;
            const left = target.scrollLeft || 0;
            if (Math.abs(top - prev.top) > 75 || Math.abs(left - prev.left) > 75) {
                scrollPositions.set(target, { top, left });
                movedEnough = true;
            }
        }

        if (movedEnough) {
            lastScrollSoundAt = now;
            _playAndroidSound('scroll');
        }
    }, { capture: true, passive: true });
}

// ---- SOLO APP ANDROID: ACERCA DE, SONIDO Y ACTUALIZACIONES ----
let _androidPendingApkUrl = '';
let _androidManualCheckPending = false;

function _isAndroidAppContext() {
    return Boolean(window.CoreAndroid && typeof window.CoreAndroid.getAppVersionInfo === 'function');
}

function _refreshAndroidAppInfoUI() {
    if (!_isAndroidAppContext()) return;
    const wrap = document.getElementById('androidAppInfoSection');
    if (wrap) wrap.style.display = 'block';

    try {
        const info = JSON.parse(window.CoreAndroid.getAppVersionInfo() || '{}');
        const verLabel = document.getElementById('androidAppVersionLabel');
        if (verLabel) {
            verLabel.textContent = `Versión instalada: v${info.versionName || '1.0'} (Compilación #${info.versionCode || 1})`;
        }
        const permBtn = document.getElementById('btnAndroidInstallPerm');
        if (permBtn && info.canInstallPackages) {
            permBtn.style.display = 'none';
        }
    } catch (e) {}

    _syncAndroidSoundButtons();
}

function _syncAndroidSoundButtons() {
    if (!window.CoreAndroid || typeof window.CoreAndroid.isSoundMuted !== 'function') return;
    try {
        const muted = Boolean(window.CoreAndroid.isSoundMuted());
        const statusLbl = document.getElementById('androidSoundStatusLabel');
        const toggleBtn = document.getElementById('btnToggleAndroidSound');
        if (statusLbl) {
            statusLbl.textContent = muted
                ? 'Sonidos silenciados actualmente.'
                : 'Sonidos futuristas activos al tocar botones y desplazarse.';
        }
        if (toggleBtn) {
            toggleBtn.textContent = muted ? '🔇 Activar sonido' : '🔊 Silenciar';
        }
    } catch (e) {}
}

function androidToggleSoundMute() {
    if (!window.CoreAndroid || typeof window.CoreAndroid.setSoundMuted !== 'function') return;
    try {
        const current = Boolean(window.CoreAndroid.isSoundMuted());
        window.CoreAndroid.setSoundMuted(!current);
        _syncAndroidSoundButtons();
    } catch (e) {}
}

function androidTestSound() {
    if (!window.CoreAndroid) return;
    try {
        if (typeof window.CoreAndroid.isSoundMuted === 'function' && window.CoreAndroid.isSoundMuted()) {
            showToast('Activa primero el sonido para probarlo.', 'info');
            return;
        }
        _playAndroidSound('success');
    } catch (e) {}
}

function _initAndroidAboutAndUpdater() {
    if (!_isAndroidAppContext()) return;
    const navAppItem = document.getElementById('navAndroidAppItem');
    if (navAppItem) {
        navAppItem.style.display = '';
    }
    _refreshAndroidAppInfoUI();

    // Comprobación silenciosa inicial después de cargar
    setTimeout(() => {
        try {
            if (_isAndroidAppContext() && typeof window.CoreAndroid.checkForAppUpdate === 'function') {
                _androidManualCheckPending = false;
                window.CoreAndroid.checkForAppUpdate();
            }
        } catch (e) {}
    }, 1800);
}

function androidCheckUpdateManual() {
    if (!_isAndroidAppContext()) return;
    const statusBox = document.getElementById('androidUpdateStatusBox');
    const btnCheck = document.getElementById('btnCheckAndroidUpdate');
    if (statusBox) statusBox.textContent = 'Consultando última versión en GitHub...';
    if (btnCheck) btnCheck.disabled = true;
    _androidManualCheckPending = true;
    try {
        window.CoreAndroid.checkForAppUpdate();
    } catch (e) {
        if (btnCheck) btnCheck.disabled = false;
    }
}

function androidStartDownloadUpdate() {
    if (!_isAndroidAppContext()) return;
    const progWrap = document.getElementById('androidUpdateProgressWrap');
    const progBar = document.getElementById('androidUpdateProgressBar');
    const progText = document.getElementById('androidUpdateProgressText');
    const btnDl = document.getElementById('btnDownloadAndroidUpdate');
    const btnCheck = document.getElementById('btnCheckAndroidUpdate');

    if (progWrap) progWrap.style.display = 'block';
    if (progBar) progBar.style.width = '5%';
    if (progText) progText.textContent = 'Conectando con GitHub para descargar actualización...';
    if (btnDl) btnDl.disabled = true;
    if (btnCheck) btnCheck.disabled = true;

    try {
        window.CoreAndroid.downloadAndInstallUpdate(_androidPendingApkUrl || '');
    } catch (e) {
        if (btnDl) btnDl.disabled = false;
        if (btnCheck) btnCheck.disabled = false;
        showToast('No se pudo iniciar la descarga.', 'error');
    }
}

function androidOpenInstallPermission() {
    if (!_isAndroidAppContext()) return;
    try {
        window.CoreAndroid.openInstallUnknownAppsSettings();
    } catch (e) {}
}

window.onAndroidUpdateCheckResult = function (res) {
    const btnCheck = document.getElementById('btnCheckAndroidUpdate');
    const statusBox = document.getElementById('androidUpdateStatusBox');
    const changelogBox = document.getElementById('androidUpdateChangelog');
    const btnDl = document.getElementById('btnDownloadAndroidUpdate');
    const navBadge = document.getElementById('androidUpdateNavBadge');
    if (btnCheck) btnCheck.disabled = false;
    if (!res) return;

    const wasManual = _androidManualCheckPending;
    _androidManualCheckPending = false;

    if (!res.success) {
        if (statusBox && wasManual) {
            statusBox.innerHTML = `<span style="color:var(--red-neon);">⚠️ ${escapeHtml(res.error || 'No se pudo verificar actualizaciones.')}</span>`;
        }
        return;
    }

    if (res.hasUpdate) {
        _androidPendingApkUrl = res.apkUrl || '';
        if (navBadge) navBadge.style.display = 'inline-block';
        if (statusBox) {
            statusBox.innerHTML = `<span style="color:var(--gold);font-weight:700;">✨ Nueva versión disponible: v${escapeHtml(res.remoteVersionName)} (Compilación #${res.remoteVersionCode})</span><br><span style="font-size:0.84rem;">Tu versión actual es v${escapeHtml(res.currentVersionName)} (#${res.currentVersionCode}).</span>`;
        }
        if (changelogBox) {
            changelogBox.style.display = res.changelog ? 'block' : 'none';
            changelogBox.textContent = res.changelog ? ('Novedades: ' + res.changelog) : '';
        }
        if (btnDl) {
            btnDl.style.display = 'inline-flex';
            btnDl.textContent = `⬇️ Descargar e instalar v${res.remoteVersionName}`;
            btnDl.disabled = false;
        }
        if (wasManual) {
            showToast(`Nueva versión v${res.remoteVersionName} disponible`, 'info');
        }
    } else {
        if (navBadge) navBadge.style.display = 'none';
        if (changelogBox) changelogBox.style.display = 'none';
        if (btnDl) btnDl.style.display = 'none';
        if (statusBox) {
            statusBox.innerHTML = `<span style="color:var(--green-neon);font-weight:700;">✅ Tu app ya está actualizada (v${escapeHtml(res.currentVersionName)}).</span>`;
        }
        if (wasManual) {
            showToast('Ya tienes la última versión instalada ✅', 'success');
        }
    }
};

window.onAndroidUpdateProgress = function (pct, msg) {
    const progWrap = document.getElementById('androidUpdateProgressWrap');
    const progBar = document.getElementById('androidUpdateProgressBar');
    const progText = document.getElementById('androidUpdateProgressText');
    if (progWrap) progWrap.style.display = 'block';
    if (progBar && typeof pct === 'number' && pct >= 0) {
        progBar.style.width = Math.min(100, Math.max(4, pct)) + '%';
    }
    if (progText && msg) progText.textContent = msg;
};

window.onAndroidUpdateFinished = function (state, launched, msg) {
    const btnDl = document.getElementById('btnDownloadAndroidUpdate');
    const btnCheck = document.getElementById('btnCheckAndroidUpdate');
    const btnPerm = document.getElementById('btnAndroidInstallPerm');
    const statusBox = document.getElementById('androidUpdateStatusBox');
    const progText = document.getElementById('androidUpdateProgressText');

    if (btnDl) btnDl.disabled = false;
    if (btnCheck) btnCheck.disabled = false;

    if (state === 'ready') {
        if (progText) progText.textContent = 'Descarga completa. Abriendo instalador de Android...';
        showToast('Actualización lista para instalar 🚀', 'success');
    } else if (state === 'needs_permission') {
        if (btnPerm) btnPerm.style.display = 'inline-flex';
        if (statusBox) {
            statusBox.innerHTML = `<span style="color:var(--gold);font-weight:700;">🔓 Descarga completa. Falta el permiso de instalación:</span><br><span>Pulsa "Permitir instalar actualizaciones", activa la casilla para CoreInvaders y regresa aquí.</span>`;
        }
        if (progText) progText.textContent = 'Esperando permiso "Instalar apps desconocidas"...';
        showToast('Activa el permiso para instalar actualizaciones', 'info');
    } else {
        if (statusBox) {
            statusBox.innerHTML = `<span style="color:var(--red-neon);">❌ ${escapeHtml(msg || 'Error al descargar actualización.')}</span>`;
        }
        if (progText) progText.textContent = msg || 'Error en la descarga.';
        showToast(msg || 'Error al descargar actualización', 'error');
    }
};

window.onAndroidInstallPermissionUpdated = function (granted) {
    const btnPerm = document.getElementById('btnAndroidInstallPerm');
    if (btnPerm) btnPerm.style.display = granted ? 'none' : btnPerm.style.display;
};

// ---- INICIALIZACIÓN INMEDIATA ----
function initApp() {
    restoreUserSession();
    try {
        const cachedCfgRaw = localStorage.getItem('coreinvaders_site_config');
        if (cachedCfgRaw) {
            const parsedCfg = JSON.parse(cachedCfgRaw);
            if (parsedCfg && typeof parsedCfg === 'object') _applySiteConfig(parsedCfg, false);
        }
    } catch (eCfg) {}
    _syncMobileDrawerPortal();
    _initAndroidUiSounds();
    _initAndroidAboutAndUpdater();
    window.addEventListener('resize', _syncMobileDrawerPortal);
    try {
        createParticles();
    } catch (e) {
        console.warn('Particles error:', e);
    }

    // Scroll navbar
    window.addEventListener('scroll', () => {
        const navbar = document.getElementById('navbar');
        if (navbar) {
            if (window.scrollY > 40) navbar.classList.add('scrolled');
            else navbar.classList.remove('scrolled');
        }
    });

    // Scroll reveal animations
    if ('IntersectionObserver' in window) {
        const revealObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        }, { threshold: 0.1 });
        document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));
    } else {
        document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
    }

    // Carga inicial completa
    loadInitialData();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
} else {
    initApp();
}

// ---- PARTICULAS DE FONDO ----
function createParticles() {
    const container = document.getElementById('particles-bg');
    if (!container) return;
    const colors = ['#00e5ff', '#6c3baa', '#ffab00', '#00b4ff'];
    for (let i = 0; i < 40; i++) {
        const p = document.createElement('div');
        p.className = 'particle';
        p.style.left = Math.random() * 100 + '%';
        p.style.animationDuration = (6 + Math.random() * 8) + 's';
        p.style.animationDelay = (Math.random() * 6) + 's';
        const size = (2 + Math.random() * 2.5) + 'px';
        p.style.width = size;
        p.style.height = size;
        p.style.background = colors[Math.floor(Math.random() * colors.length)];
        container.appendChild(p);
    }
}

// ---- TOASTS ----
function showToast(message, type = 'info') {
    if (type === 'success') _playAndroidSound('success');
    else if (type === 'error') _playAndroidSound('error');
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const icons = { success: '✅', error: '❌', info: 'ℹ️' };
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span class="toast-text">${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.transition = 'opacity 0.3s';
        toast.style.opacity = '0';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

let _activeSiteLogoUrl = '';
let _activeSiteBannerUrl = '';

// ---- NAVEGACIÓN ENTRE SECCIONES ----
function showSection(section) {
    currentSection = section;

    // Limpiar auto-refresh del torneo si salimos de la sección
    if (section !== 'torneo-detalle' && torneoAutoRefreshInterval) {
        clearInterval(torneoAutoRefreshInterval);
        torneoAutoRefreshInterval = null;
    }

    // Ocultar todas las secciones
    document.querySelectorAll('[id^="sec-"]').forEach(el => {
        el.classList.add('section-hidden');
    });

    // Mostrar la sección seleccionada
    const target = document.getElementById('sec-' + section);
    if (target) {
        target.classList.remove('section-hidden');
    }

    // Actualizar botones de navegación superior
    document.querySelectorAll('.nav-link-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.getAttribute('data-section') === section) {
            btn.classList.add('active');
        }
    });

    // Actualizar botones de navegación inferior móvil
    const bnavMap = {
        inicio: 'inicio',
        noticias: 'noticias',
        torneo: 'torneos',
        historial: 'torneos',
        'torneo-detalle': 'torneos',
        chat: 'chat'
    };
    const activeBnav = bnavMap[section] || '';
    document.querySelectorAll('.bottom-nav-btn').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-bnav') === activeBnav);
    });

    // Cerrar menú móvil
    closeMobileMenu();

    // Subir el scroll
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Cargas específicas por sección
    try {
        if (section === 'chat') loadChat();
        else if (section === 'app-info') _refreshAndroidAppInfoUI();
        else if (section === 'historial') loadHistorial();
        else if (section === 'noticias') loadNoticias();
        else if (section === 'torneo') loadTorneoRegistro();
        else if (section === 'torneo-detalle') { /* loaded via openTorneoDetalle */ }
        else if (section === 'admin' && isAdmin) loadAdminData();
    } catch (err) {
        console.error('Error al cargar sección:', err);
    }
}

function _syncMobileDrawerPortal() {
    const nav = document.getElementById('navLinks');
    const navContainer = document.querySelector('#navbar .nav-container');
    if (!nav || !navContainer) return;
    if (window.innerWidth <= 1024) {
        if (nav.parentElement !== document.body) {
            document.body.appendChild(nav);
        }
    } else {
        closeMobileMenu();
        if (nav.parentElement !== navContainer) {
            navContainer.appendChild(nav);
        }
    }
}

function toggleMenu() {
    _syncMobileDrawerPortal();
    const nav = document.getElementById('navLinks');
    const btn = document.getElementById('hamburger');
    const backdrop = document.getElementById('mobileNavBackdrop');
    const isOpening = nav ? !nav.classList.contains('open') : false;
    if (nav) nav.classList.toggle('open', isOpening);
    if (btn) btn.classList.toggle('active', isOpening);
    if (backdrop) backdrop.classList.toggle('open', isOpening);
}

function closeMobileMenu() {
    const nav = document.getElementById('navLinks');
    if (nav) nav.classList.remove('open');
    const hamburger = document.getElementById('hamburger');
    if (hamburger) hamburger.classList.remove('active');
    const backdrop = document.getElementById('mobileNavBackdrop');
    if (backdrop) backdrop.classList.remove('open');
}

function handleBottomNav(section) {
    closeMobileMenu();
    showSection(section);
}

function openTorneosFromBottomNav() {
    closeMobileMenu();
    const navTorneo = document.getElementById('navTorneo');
    const hasOpenTorneo = navTorneo && navTorneo.style.display !== 'none';
    showSection(hasOpenTorneo ? 'torneo' : 'historial');
}

const SITE_CONFIG_CACHE_KEY = 'coreinvaders_site_config';

function _normalizeMediaImageUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    const ghMatch = u.match(/^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/(?:blob|raw)\/(.+)$/i);
    if (ghMatch) {
        return `https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/${ghMatch[3]}`;
    }
    const gdFileMatch = u.match(/^https?:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (gdFileMatch) {
        return `https://lh3.googleusercontent.com/d/${gdFileMatch[1]}`;
    }
    const gdIdMatch = u.match(/^https?:\/\/drive\.google\.com\/(?:open|uc)\?[^#]*[?&]?id=([a-zA-Z0-9_-]+)/i);
    if (gdIdMatch) {
        return `https://lh3.googleusercontent.com/d/${gdIdMatch[1]}`;
    }
    return u;
}

function _applyImgSrcStrict(imgEl, configuredUrl, labelForError) {
    if (!imgEl) return;
    if (!configuredUrl) {
        imgEl.onload = null;
        imgEl.onerror = null;
        imgEl.removeAttribute('src');
        imgEl.style.visibility = 'hidden';
        return;
    }
    imgEl.onload = () => {
        imgEl.style.visibility = 'visible';
    };
    imgEl.onerror = () => {
        imgEl.style.visibility = 'hidden';
        if (isAdmin && labelForError) {
            showToast(`No se pudo cargar la imagen de ${labelForError} desde la URL configurada.`, 'error');
        }
    };
    imgEl.src = configuredUrl;
    imgEl.style.visibility = 'visible';
}

function _applySiteConfig(config, persistCache = true) {
    if (!config || typeof config !== 'object') return;
    if (persistCache) {
        try {
            localStorage.setItem(SITE_CONFIG_CACHE_KEY, JSON.stringify(config));
        } catch (e) {}
    }
    if (config.siteName) {
        document.title = config.siteName + ' — Mobile Legends Bang Bang';
        const heroTitle = document.getElementById('heroTitle');
        if (heroTitle) heroTitle.textContent = config.siteName.toUpperCase();
        const footerLogo = document.getElementById('footerLogoText');
        if (footerLogo) footerLogo.textContent = config.siteName.toUpperCase();
    }
    if (config.siteSubtitle !== undefined) {
        const sub = document.getElementById('heroSubtitle');
        if (sub && config.siteSubtitle) sub.textContent = config.siteSubtitle;
    }
    if (config.heroTagline !== undefined) {
        const tag = document.getElementById('heroTagline');
        if (tag && config.heroTagline) tag.textContent = config.heroTagline;
    }

    const normLogo = _normalizeMediaImageUrl(config.logoURL);
    _activeSiteLogoUrl = normLogo;
    _applyImgSrcStrict(document.getElementById('heroEmblemImg'), normLogo, 'Logo');
    _applyImgSrcStrict(document.getElementById('navLogoImg'), normLogo, '');

    const normBanner = _normalizeMediaImageUrl(config.bannerURL);
    _activeSiteBannerUrl = normBanner;
    _applyImgSrcStrict(document.getElementById('heroBannerImg'), normBanner, 'Banner Principal');

    if (config.acercaDe) {
        const txt = document.getElementById('acercaTexto');
        if (txt) txt.textContent = config.acercaDe;
    }
    if (config.footerText !== undefined) {
        const fDesc = document.getElementById('footerDescText');
        if (fDesc && config.footerText) fDesc.textContent = config.footerText;
    }

    try {
        if (window.CoreAndroid && typeof window.CoreAndroid.onSiteConfigUpdated === 'function') {
            window.CoreAndroid.onSiteConfigUpdated(normLogo || '');
        }
    } catch (eBridge) {}
}

// ---- DATOS INICIALES Y SINCRONIZACIÓN DE TORNEO ----
function loadInitialData() {
    if (typeof google === 'undefined' || !google.script || !google.script.run) {
        _applySiteConfig({}, false);
        return;
    }

    // Cargar configuración en vivo desde Sheets
    google.script.run
        .withSuccessHandler(config => {
            _applySiteConfig(config || {}, true);
        })
        .withFailureHandler(err => {
            console.warn('Config warning:', err);
            _applySiteConfig({}, false);
        })
        .getAllConfig();

    // Cargar y sincronizar torneos (Menú, Portada, Estado)
    google.script.run
        .withSuccessHandler(torneos => {
            syncTournamentUI(torneos || []);
        })
        .withFailureHandler(err => console.warn('Torneos sync warning:', err))
        .getTorneos();

    // Noticias en Inicio
    google.script.run
        .withSuccessHandler(noticias => {
            if (Array.isArray(noticias)) renderNewsPreview(noticias.slice(0, 3));
        })
        .withFailureHandler(err => console.warn('Noticias preview warning:', err))
        .getNoticias();

    // Banners adicionales
    google.script.run
        .withSuccessHandler(banners => {
            if (Array.isArray(banners)) renderExtraBanners(banners);
        })
        .withFailureHandler(err => console.warn('Banners warning:', err))
        .getBanners();
}

// ---- SINCRONIZAR UI DE TORNEOS (NAVBAR + INICIO) ----
function syncTournamentUI(torneos) {
    const navTorneo = document.getElementById('navTorneo');
    const navBadge = document.getElementById('navTorneoBadge');
    const heroBtn = document.getElementById('heroTorneoBtn');
    const homeSec = document.getElementById('sec-home-torneo');
    const homeCard = document.getElementById('homeTorneoCard');

    const activos = torneos.filter(t => t.estado === 'activo' || t.estado === 'proximamente' || t.estado === 'en curso');

    if (activos.length === 0) {
        // Si no hay torneos habilitados por el admin, se oculta del menú y de inicio
        if (navTorneo) navTorneo.style.display = 'none';
        if (heroBtn) heroBtn.style.display = 'none';
        if (homeSec) homeSec.style.display = 'none';
        return;
    }

    // Habilitar en el Menú desplegable
    if (navTorneo) navTorneo.style.display = '';
    if (heroBtn) heroBtn.style.display = 'inline-flex';

    const tieneActivo = activos.some(t => t.estado === 'activo');
    if (navBadge) {
        navBadge.style.display = 'inline-block';
        navBadge.textContent = tieneActivo ? 'ABIERTO' : 'PRÓXIMO';
    }

    // Mostrar tarjeta destacada en la Página de Inicio
    if (homeSec && homeCard) {
        homeSec.style.display = 'block';
        const mainTorneo = activos[0];
        const tipoLabel = mainTorneo.tipo === '1v1' ? '⚔️ 1 vs 1 (Individual)' :
            mainTorneo.tipo === '3v3' ? '👥 3 vs 3 (Equipos)' : '🏟️ 5 vs 5 (Equipos)';

        if (mainTorneo.estado === 'en curso') {
            homeCard.innerHTML = `
        <div class="card tournament-card animate-in" style="border-left:5px solid var(--blue-neon);padding:25px;cursor:pointer;" onclick="openTorneoDetalle('${mainTorneo.id}')">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <span class="tournament-type">${tipoLabel}</span>
            <span class="tournament-status status-encurso">⚔️ ¡EN CURSO!</span>
          </div>
          <h3 style="font-family:'Orbitron';font-size:1.6rem;color:#fff;margin:15px 0 8px;">${escapeHtml(mainTorneo.nombre)}</h3>
          <p style="color:var(--text-secondary);font-size:1.05rem;margin-bottom:20px;">
            ¡El torneo está en curso! Haz click para ver los enfrentamientos y el bracket en vivo.
          </p>
          <button type="button" class="btn btn-primary" style="font-size:1.1rem;padding:14px 30px;" onclick="event.stopPropagation();openTorneoDetalle('${mainTorneo.id}')">
            🏆 VER BRACKET EN VIVO
          </button>
        </div>
      `;
        } else if (mainTorneo.estado === 'activo') {
            homeCard.innerHTML = `
        <div class="card tournament-card animate-in" style="border-left:5px solid var(--green-neon);padding:25px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <span class="tournament-type">${tipoLabel}</span>
            <span class="tournament-status status-activo">✅ ¡REGISTROS ABIERTOS! (MÁXIMO 8 CUPOS)</span>
          </div>
          <h3 style="font-family:'Orbitron';font-size:1.6rem;color:#fff;margin:15px 0 8px;">${escapeHtml(mainTorneo.nombre)}</h3>
          <p style="color:var(--text-secondary);font-size:1.05rem;margin-bottom:20px;">
            ¡El torneo ha sido habilitado por los administradores! Inscribe tu nick o escuadra antes de que se agoten los 8 cupos disponibles.
          </p>
          <button type="button" class="btn btn-gold" style="font-size:1.1rem;padding:14px 30px;" onclick="showSection('torneo')">
            ⚡ ¡IR AL FORMULARIO DE REGISTRO!
          </button>
        </div>
      `;
        } else {
            homeCard.innerHTML = `
        <div class="card tournament-card animate-in" style="border-left:5px solid var(--gold);padding:25px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <span class="tournament-type">${tipoLabel}</span>
            <span class="tournament-status status-proximamente">🕐 PRÓXIMAMENTE</span>
          </div>
          <h3 style="font-family:'Orbitron';font-size:1.6rem;color:#fff;margin:15px 0 8px;">${escapeHtml(mainTorneo.nombre)}</h3>
          <p class="text-center text-gold mt-20" style="font-size:1.15rem;font-weight:700;">
            📅 El registro se apertura el día <strong>${mainTorneo.fechaApertura || 'Por definir'}</strong> a las <strong>${mainTorneo.horaApertura || 'Por definir'}</strong>
          </p>
          <div class="countdown" id="homeCountdown"></div>
          <div style="text-align:center;margin-top:20px;">
            <button type="button" class="btn btn-outline" onclick="showSection('torneo')">
              🎮 Ver Detalles del Torneo
            </button>
          </div>
        </div>
      `;
            if (mainTorneo.fechaApertura) {
                startCountdown('homeCountdown', mainTorneo.fechaApertura, mainTorneo.horaApertura);
            }
        }
    }
}

// ---- NOTICIAS ----
function renderNewsPreview(noticias) {
    const container = document.getElementById('newsPreview');
    if (!container) return;
    if (!noticias || noticias.length === 0) {
        container.innerHTML = '<p class="text-center text-muted">No hay noticias publicadas por ahora.</p>';
        return;
    }
    // Cache for modal
    noticias.forEach(n => {
        if (!_allNewsCache.find(x => x.id === n.id)) _allNewsCache.push(n);
    });
    container.innerHTML = noticias.map(n => renderNewsCard(n)).join('');
}

function loadNoticias() {
    if (typeof google === 'undefined') return;
    google.script.run
        .withSuccessHandler(noticias => {
            const container = document.getElementById('newsFull');
            const noMsg = document.getElementById('noNewsMsg');
            if (!noticias || noticias.length === 0) {
                if (container) container.innerHTML = '';
                if (noMsg) noMsg.style.display = '';
                return;
            }
            if (noMsg) noMsg.style.display = 'none';
            // Cache for modal
            _allNewsCache = noticias;
            if (container) container.innerHTML = noticias.map(n => renderNewsCard(n)).join('');
        })
        .withFailureHandler(e => showToast('Error al cargar noticias', 'error'))
        .getNoticias();
}

// ---- GLOBAL NEWS STORE (for modal) ----
let _allNewsCache = [];

function renderNewsCard(n) {
    let media = '';
    if (n.imagenURL) {
        media = `<img src="${escapeHtml(n.imagenURL)}" alt="${escapeHtml(n.titulo)}" onerror="this.style.display='none'">`;
    }
    if (n.videoURL) {
        const videoId = extractYouTubeId(n.videoURL);
        if (videoId) {
            media += `<div class="video-embed"><iframe src="https://www.youtube.com/embed/${videoId}" allowfullscreen></iframe></div>`;
        }
    }
    return `
    <div class="card news-card" onclick="openNewsModal('${escapeHtml(n.id || '')}')">
      ${media}
      <h3>${escapeHtml(n.titulo)}</h3>
      <div class="news-date">📅 ${n.fecha || ''} ${n.autor ? '• Por ' + escapeHtml(n.autor) : ''}</div>
      <p>${escapeHtml(n.contenido)}</p>
      <div class="news-card-footer">📖 Leer más →</div>
    </div>
  `;
}

// ---- NEWS DETAIL MODAL ----
function openNewsModal(newsId) {
    const n = _allNewsCache.find(x => x.id === newsId);
    if (!n) return;

    const modal = document.getElementById('newsModal');
    const content = document.getElementById('newsModalContent');
    if (!modal || !content) return;

    let imageHtml = '';
    if (n.imagenURL) {
        imageHtml = `<img class="news-modal-image" src="${escapeHtml(n.imagenURL)}" alt="${escapeHtml(n.titulo)}" onerror="this.style.display='none'">`;
    }

    let videoHtml = '';
    if (n.videoURL) {
        const videoId = extractYouTubeId(n.videoURL);
        if (videoId) {
            videoHtml = `<div class="news-modal-video"><iframe src="https://www.youtube.com/embed/${videoId}" allowfullscreen></iframe></div>`;
        }
    }

    content.innerHTML = `
            ${imageHtml}
            <div class="news-modal-body">
                <h2>${escapeHtml(n.titulo)}</h2>
                <div class="news-modal-meta">📅 ${n.fecha || ''} ${n.autor ? '• Por ' + escapeHtml(n.autor) : ''}</div>
                <div class="news-modal-content">${escapeHtml(n.contenido)}</div>
                ${videoHtml}
            </div>
        `;

    modal.classList.add('active');
}

function closeNewsModal() {
    const modal = document.getElementById('newsModal');
    if (modal) modal.classList.remove('active');
}

function extractYouTubeId(url) {
    if (!url) return null;
    const regex = /(?:youtube\.com\/(?:watch\?v=|embed\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
    const match = url.match(regex);
    return match ? match[1] : null;
}

// ---- BANNERS ----
function renderExtraBanners(banners) {
    const container = document.getElementById('bannersExtra');
    if (!container) return;
    const activeBanners = banners.filter(b => b.activo);
    if (activeBanners.length === 0) {
        container.innerHTML = '';
        return;
    }
    container.innerHTML = activeBanners.map(b => `
    <div class="banner-carousel" style="margin-bottom:15px;">
      <img src="${escapeHtml(b.imagenURL)}" alt="${escapeHtml(b.titulo)}" onerror="this.parentElement.style.display='none'">
      ${b.titulo ? `<div class="banner-title-overlay">${escapeHtml(b.titulo)}</div>` : ''}
    </div>
  `).join('');
}

// ---- REGISTRO AL CLAN ----
function registrarClan() {
    try {
        const nombreEl = document.getElementById('clanNombre');
        const nickEl = document.getElementById('clanNick');
        const gameIdEl = document.getElementById('clanGameId');
        const celularEl = document.getElementById('clanCelular');
        const emailEl = document.getElementById('clanEmail');

        const nombre = nombreEl ? nombreEl.value.trim() : '';
        const nick = nickEl ? nickEl.value.trim() : '';
        const gameId = gameIdEl ? gameIdEl.value.trim() : '';
        const celular = celularEl ? celularEl.value.trim() : '';
        const email = emailEl ? emailEl.value.trim() : '';
        const checkedRoles = Array.from(document.querySelectorAll('input[name="clanRolCheck"]:checked')).map(cb => cb.value);
        const rol = checkedRoles.join(', ');

        if (!nombre || !nick || !gameId || !celular || !email || checkedRoles.length === 0) {
            showToast('Por favor completa todos los campos y selecciona al menos 1 rol', 'error');
            return;
        }

        if (!isValidEmailAddress(email)) {
            showToast('Ingresa un correo electrónico válido (debe contener @ y dominio, ej: usuario@gmail.com)', 'error');
            return;
        }

        const msgBox = document.getElementById('clanRegSuccessMsg');
        if (msgBox) msgBox.style.display = 'none';

        const submitBtn = document.querySelector('#sec-clan button[onclick="registrarClan()"]');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = '⏳ ENVIANDO SOLICITUD...';
        }
        showToast('Enviando solicitud al clan...', 'info');

        google.script.run
            .withSuccessHandler(r => {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = '⚔️ ENVIAR SOLICITUD';
                }
                if (r && r.success) {
                    showToast('¡Solicitud enviada con éxito! Revisa tu correo en las próximas horas ✉️', 'success');
                    if (msgBox) {
                        msgBox.innerHTML = `✅ <strong>¡Solicitud enviada con éxito!</strong><br>En las próximas horas recibirás una respuesta en tu correo (<strong>${escapeHtml(email)}</strong>). Recuerda revisar tu <strong>buzón principal, no deseados y spam</strong>.`;
                        msgBox.style.display = 'block';
                    }
                    if (nombreEl) nombreEl.value = '';
                    if (nickEl) nickEl.value = '';
                    if (gameIdEl) gameIdEl.value = '';
                    if (celularEl) celularEl.value = '';
                    if (emailEl) emailEl.value = '';
                    document.querySelectorAll('input[name="clanRolCheck"]').forEach(cb => { cb.checked = false; });
                } else {
                    showToast((r && r.message) || 'Error al enviar la solicitud', 'error');
                }
            })
            .withFailureHandler(e => {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.textContent = '⚔️ ENVIAR SOLICITUD';
                }
                showToast('Error: ' + (e && e.message ? e.message : e), 'error');
            })
            .registrarClan(nombre, nick, gameId, rol, celular, email);
    } catch (err) {
        showToast('Error en el formulario: ' + err.message, 'error');
    }
}

// ---- HISTORIAL DE TORNEOS ----
function loadHistorial() {
    const gate = document.getElementById('historialAuthGate');
    const container = document.getElementById('historialGrid');
    const noMsg = document.getElementById('noHistoryMsg');

    if (!isUserAuthorized()) {
        if (container) container.innerHTML = '';
        if (noMsg) noMsg.style.display = 'none';
        renderAuthGate(
            'historialAuthGate',
            '🔒 ACCESO RESTRINGIDO — SEGUIMIENTO DE TORNEOS',
            'Solo los usuarios registrados pueden hacer seguimiento a los torneos, revisar el historial y ver los brackets en vivo.',
            () => loadHistorial()
        );
        return;
    }
    if (gate) gate.innerHTML = '';

    if (typeof google === 'undefined') return;
    google.script.run
        .withSuccessHandler(torneos => {
            const container = document.getElementById('historialGrid');
            const noMsg = document.getElementById('noHistoryMsg');
            if (!torneos || torneos.length === 0) {
                if (container) container.innerHTML = '';
                if (noMsg) noMsg.style.display = '';
                return;
            }
            if (noMsg) noMsg.style.display = 'none';
            if (container) {
                container.innerHTML = torneos.map(t => {
                    const statusClass = t.estado === 'activo' ? 'status-activo' :
                        t.estado === 'proximamente' ? 'status-proximamente' :
                            t.estado === 'en curso' ? 'status-encurso' :
                                t.estado === 'finalizado' ? 'status-finalizado' : 'status-cerrado';
                    const statusLabel = t.estado === 'activo' ? '✅ Registros Abiertos' :
                        t.estado === 'proximamente' ? '🕐 Próximamente' :
                            t.estado === 'en curso' ? '⚔️ En Curso' :
                                t.estado === 'finalizado' ? '🏆 Finalizado' : '❌ Cerrado';
                    const tipoLabel = t.tipo === '1v1' ? '⚔️ 1 vs 1' : t.tipo === '3v3' ? '👥 3 vs 3' : '🏟️ 5 vs 5';

                    // Users can click to see detail if torneo is en curso OR if admin
                    const canViewDetail = (t.estado === 'en curso' || t.estado === 'activo' || isAdmin);
                    const clickAction = canViewDetail ? `onclick="openTorneoDetalle('${t.id}')"` : '';
                    const clickStyle = canViewDetail ? 'cursor:pointer;' : '';

                    return `
            <div class="card tournament-card" style="${clickStyle}" ${clickAction}>
              <span class="tournament-type">${tipoLabel}</span>
              <span class="tournament-status ${statusClass}">${statusLabel}</span>
              <h3 class="tournament-name">${escapeHtml(t.nombre)}</h3>
              <div class="tournament-info">
                📅 Creado: ${t.fechaCreacion || '-'} &nbsp;|&nbsp; 👥 Inscritos: ${t.participantes || 0}/8
                ${t.fechaApertura ? '&nbsp;|&nbsp; 🗓️ Apertura: ' + t.fechaApertura + (t.horaApertura ? ' ' + t.horaApertura : '') : ''}
              </div>
              ${t.estado === 'activo' ? `<button type="button" class="btn btn-sm btn-gold mt-20" onclick="event.stopPropagation();showSection('torneo')">⚡ Inscribirse</button>` : ''}
              ${canViewDetail ? '<p class="text-muted" style="font-size:0.8rem;margin-top:8px;">👁️ Click para ver detalle</p>' : ''}
            </div>
          `;
                }).join('');
            }
        })
        .withFailureHandler(e => showToast('Error al cargar historial', 'error'))
        .getHistorialTorneos();
}

// ---- REGISTRO A TORNEO (SECCIÓN COMPLETA) ----
function loadTorneoRegistro() {
    const gate = document.getElementById('torneoAuthGate');
    const container = document.getElementById('torneoContent');

    if (!isUserAuthorized()) {
        if (container) container.innerHTML = '';
        renderAuthGate(
            'torneoAuthGate',
            '🔒 INICIA SESIÓN PARA INSCRIBIRTE A UN TORNEO',
            'Para registrarte en los torneos de CoreInvaders necesitas iniciar sesión con tu cuenta registrada.',
            () => loadTorneoRegistro()
        );
        return;
    }
    if (gate) gate.innerHTML = '';

    if (typeof google === 'undefined') return;
    google.script.run
        .withSuccessHandler(torneos => {
            const container = document.getElementById('torneoContent');
            if (!container) return;

            countdownIntervals.forEach(id => clearInterval(id));
            countdownIntervals = [];

            const activeTorneos = (torneos || []).filter(t => t.estado === 'activo' || t.estado === 'proximamente' || t.estado === 'en curso');

            if (activeTorneos.length === 0) {
                container.innerHTML = `
          <div class="card text-center" style="padding:40px 20px;">
            <div class="proximamente-badge" style="justify-content:center;margin:0 auto 15px;">
              🕐 PRÓXIMAMENTE
            </div>
            <h3 style="font-family:'Orbitron';color:#fff;margin-bottom:10px;">No hay torneos habilitados actualmente</h3>
            <p class="text-muted">El administrador activará la convocatoria muy pronto. ¡Mantente atento al chat y a las noticias!</p>
          </div>
        `;
                return;
            }

            container.innerHTML = activeTorneos.map((t, idx) => {
                const tipoLabel = t.tipo === '1v1' ? '⚔️ 1 vs 1 (Individual - Máx 8 participantes)' :
                    t.tipo === '3v3' ? '👥 3 vs 3 (Equipos de 3 - Máx 8 equipos)' : '🏟️ 5 vs 5 (Equipos de 5 - Máx 8 equipos)';

                if (t.estado === 'en curso') {
                    return `
            <div class="card tournament-card mb-20" style="border-left:5px solid var(--blue-neon);cursor:pointer;" onclick="openTorneoDetalle('${t.id}')">
              <span class="tournament-type">${tipoLabel}</span>
              <span class="tournament-status status-encurso">⚔️ En Curso</span>
              <h3 class="tournament-name">${escapeHtml(t.nombre)}</h3>
              <p class="text-center text-cyan mt-20" style="font-size:1.1rem;font-weight:700;">
                ¡Este torneo está en curso! Haz click para ver el bracket de enfrentamientos.
              </p>
              <div style="text-align:center;margin-top:15px;">
                <button type="button" class="btn btn-primary" onclick="event.stopPropagation();openTorneoDetalle('${t.id}')">🏆 Ver Bracket</button>
              </div>
            </div>
          `;
                }

                if (t.estado === 'proximamente') {
                    return `
            <div class="card tournament-card mb-20">
              <span class="tournament-type">${tipoLabel}</span>
              <span class="tournament-status status-proximamente">🕐 Próximamente</span>
              <h3 class="tournament-name">${escapeHtml(t.nombre)}</h3>
              <p class="text-center text-gold mt-20" style="font-size:1.15rem;font-weight:700;">
                📅 El registro se apertura el día <strong>${t.fechaApertura || 'TBD'}</strong> a las <strong>${t.horaApertura || 'TBD'}</strong>
              </p>
              <div class="countdown" id="regCountdown-${idx}"></div>
            </div>
          `;
                }

                return `
          <div class="card tournament-card mb-20">
            <span class="tournament-type">${tipoLabel}</span>
            <span class="tournament-status status-activo">✅ Registros Abiertos (Máximo 8 cupos)</span>
            <h3 class="tournament-name">${escapeHtml(t.nombre)}</h3>
            <div id="regForm-${t.id}">
              ${renderTorneoForm(t)}
            </div>
          </div>
        `;
            }).join('');

            // Activar cuentas regresivas y precargar lista de jugadores en 3v3 / 5v5
            activeTorneos.forEach((t, idx) => {
                if (t.estado === 'proximamente' && t.fechaApertura) {
                    startCountdown(`regCountdown-${idx}`, t.fechaApertura, t.horaApertura);
                } else if (t.estado === 'activo' && (t.tipo === '3v3' || t.tipo === '5v5')) {
                    _loadPlayersForTeamRegistration(t.id);
                }
            });
        })
        .withFailureHandler(e => showToast('Error al cargar torneos', 'error'))
        .getTorneos();
}

function renderTorneoForm(torneo) {
    const tipo = torneo.tipo;
    const isBootstrapAdmin = Boolean(currentUser && currentUser.email === 'admin');
    const uNombre = (currentUser && !isBootstrapAdmin) ? escapeHtml(currentUser.nombre || '') : '';
    const uNick = (currentUser && !isBootstrapAdmin) ? escapeHtml(currentUser.nick || '') : '';
    const uGameId = (currentUser && !isBootstrapAdmin) ? escapeHtml(currentUser.gameId || '') : '';
    const uTel = (currentUser && !isBootstrapAdmin) ? escapeHtml(currentUser.telefono || '') : '';
    const uEmail = (currentUser && !isBootstrapAdmin && String(currentUser.email || '').includes('@')) ? escapeHtml(currentUser.email || '') : '';

    if (tipo === '1v1') {
        const emailReadonlyAttr = uEmail ? 'readonly' : '';
        return `
      <div class="mt-20">
        <div class="form-group">
          <label>Nombre del Participante</label>
          <input type="text" class="form-control" id="reg-nombre-${torneo.id}" placeholder="Tu nombre real" value="${uNombre}">
        </div>
        <div class="form-group">
          <label>Nick del Juego (In-Game Name)</label>
          <input type="text" class="form-control" id="reg-nick-${torneo.id}" placeholder="Tu nick en Mobile Legends" value="${uNick}">
        </div>
        <div class="form-group">
          <label>🆔 ID del Juego (Obligatorio y único)</label>
          <input type="text" class="form-control" id="reg-gameid-${torneo.id}" placeholder="Ej: 123456789 (1234)" value="${uGameId}">
        </div>
        <div class="form-group">
          <label>📱 Número de Teléfono / WhatsApp de Contacto</label>
          <input type="tel" class="form-control" id="reg-tel-${torneo.id}" placeholder="Ej: +51 987654321 (con WhatsApp activo)" value="${uTel}">
        </div>
        <div class="form-group">
          <label>📧 Correo Electrónico de tu Cuenta <span style="color:var(--gold);">(para recibir notificaciones del torneo)</span></label>
          <input type="email" class="form-control email-field" id="reg-email-${torneo.id}" placeholder="tucorreo@gmail.com" value="${uEmail}" ${emailReadonlyAttr}>
        </div>
        <button type="button" class="btn btn-gold" style="width:100%;font-size:1.05rem;" onclick="submitRegistro1v1('${torneo.id}')">
          ⚡ COMPLETAR REGISTRO INDIVIDUAL (1 vs 1)
        </button>
      </div>
    `;
    }

    const extraTitulares = tipo === '3v3' ? 2 : 4;
    const maxSuplentes = tipo === '3v3' ? 1 : 2;
    const state = _ensureTeamRegState(torneo.id, tipo);
    const leaderHasGid = Boolean(parseAndNormalizeMLBBId(uGameId));

    const leaderCardHtml = `
      <div class="member-fields" style="border:1px solid rgba(0,229,255,0.35);border-radius:10px;padding:15px;margin-bottom:15px;background:rgba(0,229,255,0.05);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <h4 style="color:var(--cyan-neon);margin:0;font-size:0.95rem;">👑 Titular #1 — Líder del Equipo (Tu Cuenta)</h4>
          <span class="badge ${leaderHasGid ? 'badge-cyan' : 'badge-gold'}">${leaderHasGid ? '✅ Verificado' : '⚠️ Falta GameID'}</span>
        </div>
        <div style="font-size:0.9rem;color:var(--text-primary);line-height:1.6;">
          <div><strong>Nombre:</strong> ${uNombre || '-'}</div>
          <div><strong>Nick MLBB:</strong> <span style="color:var(--cyan-neon);">${uNick || '-'}</span></div>
          <div><strong>🆔 GameID:</strong> <span style="color:${leaderHasGid ? 'var(--gold)' : 'var(--red-neon)'};font-weight:700;">${uGameId || 'NO REGISTRADO EN TU PERFIL'}</span></div>
        </div>
        ${!leaderHasGid ? `
          <div style="margin-top:10px;padding:10px;border-radius:8px;background:rgba(255,82,82,0.12);border:1px solid rgba(255,82,82,0.45);font-size:0.82rem;color:#ff8a80;">
            ⚠️ No podrás inscribir tu equipo hasta completar tu GameID (ej: 123456789 (1234)) en tu perfil.
            <div style="margin-top:8px;">
              <button type="button" class="btn btn-sm btn-gold" onclick="openUserProfileModal()">⚙️ Completar GameID en Mi Perfil</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    let titularesHtml = `
      <div style="margin-bottom:16px;">
        <h4 style="color:var(--cyan-neon);font-family:'Orbitron',sans-serif;font-size:0.88rem;margin-bottom:8px;">
          ⚔️ TITULARES OBLIGATORIOS (${extraTitulares} JUGADORES REGISTRADOS)
        </h4>
        <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:12px;">
          Busca por ID del Juego, Nombre o Nick y selecciona obligatoriamente a tus compañeros ya registrados. Todos deben tener su GameID completo en su perfil.
        </p>
    `;
    for (let i = 0; i < extraTitulares; i++) {
        titularesHtml += `<div id="reg-slot-titular-${torneo.id}-${i}">${_renderTeamSlotCard(torneo.id, 'titular', i, state.titulares[i])}</div>`;
    }
    titularesHtml += `</div>`;

    let suplentesHtml = `
      <div style="margin:20px 0 15px;padding:12px 15px;background:rgba(255,184,0,0.06);border:1px dashed rgba(255,184,0,0.35);border-radius:10px;">
        <h4 style="color:var(--gold);font-family:'Orbitron',sans-serif;font-size:0.88rem;margin-bottom:6px;">
          🛡️ JUGADORES SUPLENTES (OPCIONAL — MÁXIMO ${maxSuplentes})
        </h4>
        <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:12px;">
          Si deseas agregar suplentes, selecciónalos obligatoriamente de la lista de usuarios registrados.
        </p>
    `;
    for (let s = 0; s < maxSuplentes; s++) {
        suplentesHtml += `<div id="reg-slot-suplente-${torneo.id}-${s}">${_renderTeamSlotCard(torneo.id, 'suplente', s, state.suplentes[s])}</div>`;
    }
    suplentesHtml += `</div>`;

    return `
    <div class="mt-20">
      <div class="form-group">
        <label>Nombre del Equipo</label>
        <input type="text" class="form-control" id="reg-team-${torneo.id}" placeholder="Nombre oficial de tu equipo / escuadra">
      </div>
      <div class="form-group">
        <label>📱 Número de WhatsApp de Contacto (Líder / Capitán)</label>
        <input type="tel" class="form-control" id="reg-tel-${torneo.id}" placeholder="Ej: +51 987654321 (con WhatsApp activo para coordinar sala)" value="${uTel}">
      </div>
      ${leaderCardHtml}
      ${titularesHtml}
      ${suplentesHtml}
      <button type="button" class="btn btn-gold" style="width:100%;font-size:1.05rem;" onclick="submitRegistroTeam('${torneo.id}', '${tipo}')">
        ⚡ REGISTRAR EQUIPO (${tipo})
      </button>
    </div>
  `;
}

window._teamRegState = window._teamRegState || {};

function _ensureTeamRegState(torneoId, tipo) {
    const extraTitulares = tipo === '3v3' ? 2 : 4;
    const maxSuplentes = tipo === '3v3' ? 1 : 2;
    const existing = window._teamRegState[torneoId];
    if (!existing || existing.tipo !== tipo) {
        window._teamRegState[torneoId] = {
            tipo: tipo,
            players: existing && Array.isArray(existing.players) ? existing.players : null,
            titulares: new Array(extraTitulares).fill(null),
            suplentes: new Array(maxSuplentes).fill(null)
        };
    }
    return window._teamRegState[torneoId];
}

function _loadPlayersForTeamRegistration(torneoId, onLoadedCb) {
    const reqEmail = currentUser ? currentUser.email : '';
    google.script.run
        .withSuccessHandler(r => {
            const list = (r && r.success && Array.isArray(r.players)) ? r.players : [];
            if (!window._teamRegState[torneoId]) {
                window._teamRegState[torneoId] = { tipo: '', players: list, titulares: [], suplentes: [] };
            } else {
                window._teamRegState[torneoId].players = list;
            }
            if (typeof onLoadedCb === 'function') onLoadedCb(list);
        })
        .withFailureHandler(e => {
            showToast('Error al cargar jugadores: ' + e.message, 'error');
            if (typeof onLoadedCb === 'function') onLoadedCb([]);
        })
        .getJugadoresDisponiblesTorneo(torneoId, reqEmail);
}

function _renderTeamSlotCard(torneoId, roleType, slotIndex, playerObj) {
    const isTitular = roleType === 'titular';
    const roleTitle = isTitular ? `Integrante Titular #${slotIndex + 2} (Obligatorio)` : `Suplente #${slotIndex + 1} (Opcional)`;

    if (!playerObj) {
        return `
          <div class="player-slot-card">
            <div>
              <div style="font-weight:700;color:${isTitular ? 'var(--cyan-neon)' : 'var(--gold)'};font-size:0.9rem;">👤 ${roleTitle}</div>
              <div style="font-size:0.78rem;color:var(--text-muted);">Sin seleccionar — elige un usuario registrado</div>
            </div>
            <button type="button" class="btn btn-sm btn-cyan" onclick="openTeamPlayerPicker('${torneoId}', '${roleType}', ${slotIndex})">
              🔍 Buscar y Seleccionar
            </button>
          </div>
        `;
    }

    const validGid = Boolean(playerObj.hasValidGameId);
    const statusText = validGid
        ? `🆔 ${escapeHtml(playerObj.gameId)} · ✅ Listo`
        : '⚠️ Sin GameID completo en su perfil (no se puede guardar)';

    return `
      <div class="player-slot-card ${validGid ? 'filled' : 'invalid'}">
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;color:${isTitular ? 'var(--cyan-neon)' : 'var(--gold)'};font-size:0.82rem;">👤 ${roleTitle}</div>
          <div style="font-weight:700;color:var(--text-primary);font-size:0.95rem;">
            ${escapeHtml(playerObj.nick)} <span style="font-weight:400;color:var(--text-secondary);">(${escapeHtml(playerObj.nombre)})</span>
          </div>
          <div style="font-size:0.78rem;color:${validGid ? 'var(--green-neon)' : 'var(--red-neon)'};margin-top:2px;">
            ${statusText}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-outline" onclick="openTeamPlayerPicker('${torneoId}', '${roleType}', ${slotIndex})">
            🔄 Cambiar
          </button>
          <button type="button" class="btn btn-sm btn-danger" onclick="clearTeamSlot('${torneoId}', '${roleType}', ${slotIndex})">
            ✕ Quitar
          </button>
        </div>
      </div>
    `;
}

function clearTeamSlot(torneoId, roleType, slotIndex) {
    const state = window._teamRegState[torneoId];
    if (!state) return;
    if (roleType === 'titular') state.titulares[slotIndex] = null;
    else state.suplentes[slotIndex] = null;
    const slotEl = document.getElementById(`reg-slot-${roleType}-${torneoId}-${slotIndex}`);
    if (slotEl) slotEl.innerHTML = _renderTeamSlotCard(torneoId, roleType, slotIndex, null);
}

function openTeamPlayerPicker(torneoId, roleType, slotIndex) {
    const modal = document.getElementById('playerPickerModal');
    const content = document.getElementById('playerPickerModalContent');
    if (!modal || !content) return;

    const state = window._teamRegState[torneoId];
    if (!state || !Array.isArray(state.players)) {
        _loadPlayersForTeamRegistration(torneoId, () => {
            openTeamPlayerPicker(torneoId, roleType, slotIndex);
        });
        return;
    }

    const slotLabel = roleType === 'titular' ? `Titular #${slotIndex + 2}` : `Suplente #${slotIndex + 1}`;
    window._activePickerTarget = { torneoId, roleType, slotIndex };

    content.innerHTML = `
      <h2 style="font-family:'Orbitron';color:var(--cyan-neon);font-size:1.05rem;margin-bottom:6px;text-align:center;">
        🔍 SELECCIONAR ${slotLabel.toUpperCase()}
      </h2>
      <p style="font-size:0.8rem;color:var(--text-muted);text-align:center;margin-bottom:12px;">
        Busca por ID del Juego, Nombre o Nick entre los jugadores registrados en la plataforma.
      </p>
      <div class="form-group" style="margin-bottom:8px;">
        <input type="text" class="form-control" id="playerPickerSearch"
          placeholder="🔍 Buscar por GameID, Nombre o Nick..."
          oninput="renderFilteredTeamPickerList()">
      </div>
      <div id="playerPickerListBox" class="player-picker-list"></div>
    `;

    modal.classList.add('active');
    renderFilteredTeamPickerList();
    setTimeout(() => {
        const inp = document.getElementById('playerPickerSearch');
        if (inp) inp.focus();
    }, 80);
}

function closePlayerPickerModal() {
    const modal = document.getElementById('playerPickerModal');
    if (modal) modal.classList.remove('active');
}

function renderFilteredTeamPickerList() {
    const box = document.getElementById('playerPickerListBox');
    const target = window._activePickerTarget;
    if (!box || !target) return;
    const state = window._teamRegState[target.torneoId];
    const allPlayers = (state && Array.isArray(state.players)) ? state.players : [];
    const q = (document.getElementById('playerPickerSearch')?.value || '').trim().toLowerCase();

    const selectedElsewhere = new Set();
    state.titulares.forEach((p, idx) => {
        if (p && !(target.roleType === 'titular' && idx === target.slotIndex)) selectedElsewhere.add(p.id);
    });
    state.suplentes.forEach((p, idx) => {
        if (p && !(target.roleType === 'suplente' && idx === target.slotIndex)) selectedElsewhere.add(p.id);
    });

    const filtered = allPlayers.filter(p => {
        if (!q) return true;
        return (p.nombre && p.nombre.toLowerCase().includes(q)) ||
            (p.nick && p.nick.toLowerCase().includes(q)) ||
            (p.gameId && p.gameId.toLowerCase().includes(q));
    });

    if (filtered.length === 0) {
        box.innerHTML = '<p class="text-muted" style="text-align:center;padding:18px 8px;">No se encontraron jugadores registrados con ese criterio.</p>';
        return;
    }

    box.innerHTML = filtered.map(p => {
        let disabled = false;
        let badgeHtml = `<span style="color:var(--green-neon);font-weight:700;font-size:0.78rem;">✅ Elegir</span>`;
        let extraClass = '';

        if (p.isSelf) {
            disabled = true;
            badgeHtml = `<span style="color:var(--cyan-neon);font-size:0.75rem;">👑 Tú (Líder)</span>`;
        } else if (selectedElsewhere.has(p.id)) {
            disabled = true;
            badgeHtml = `<span style="color:var(--text-muted);font-size:0.75rem;">Ya elegido</span>`;
        } else if (p.yaInscrito) {
            disabled = true;
            badgeHtml = `<span style="color:var(--red-neon);font-size:0.75rem;">🔒 En ${escapeHtml(p.equipoActual || 'otro equipo')}</span>`;
        } else if (!p.hasValidGameId) {
            extraClass = 'missing-gid';
            badgeHtml = `<span style="color:var(--gold);font-size:0.75rem;font-weight:700;">⚠️ Sin GameID</span>`;
        }

        return `
          <button type="button" class="player-picker-row ${extraClass}" ${disabled ? 'disabled' : ''}
            onclick="selectTeamPlayerFromPicker('${escapeHtml(p.id)}')">
            <div style="min-width:0;flex:1;">
              <div style="font-weight:700;font-size:0.95rem;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                🎮 ${escapeHtml(p.nick)} <span style="font-weight:400;color:var(--text-secondary);">(${escapeHtml(p.nombre)})</span>
              </div>
              <div style="font-size:0.78rem;color:${p.hasValidGameId ? 'var(--gold)' : 'var(--red-neon)'};margin-top:2px;">
                🆔 ${p.hasValidGameId ? escapeHtml(p.gameId) : 'No completó su GameID en su perfil'}
              </div>
            </div>
            <div>${badgeHtml}</div>
          </button>
        `;
    }).join('');
}

function selectTeamPlayerFromPicker(playerId) {
    const target = window._activePickerTarget;
    if (!target) return;
    const state = window._teamRegState[target.torneoId];
    if (!state || !Array.isArray(state.players)) return;
    const found = state.players.find(p => p.id === playerId);
    if (!found) return;

    if (!found.hasValidGameId) {
        showToast(`Al usuario ${found.nombre} (${found.nick}) no se le permite registrar porque no completó la información de GameID en su perfil.`, 'error');
    }

    if (target.roleType === 'titular') state.titulares[target.slotIndex] = found;
    else state.suplentes[target.slotIndex] = found;

    const slotEl = document.getElementById(`reg-slot-${target.roleType}-${target.torneoId}-${target.slotIndex}`);
    if (slotEl) slotEl.innerHTML = _renderTeamSlotCard(target.torneoId, target.roleType, target.slotIndex, found);
    closePlayerPickerModal();
}

function parseAndNormalizeMLBBId(raw) {
    const str = String(raw || '').trim();
    const match = str.match(/^\s*(\d+)\s*\(\s*(\d+)\s*\)\s*$/);
    if (!match) return null;
    return `${match[1]}(${match[2]})`;
}

function isValidEmailAddress(email) {
    const clean = String(email || '').trim();
    if (!clean || clean.length > 254) return false;
    if (clean.indexOf('..') !== -1) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

let pendingPinRegistration = null;
let emailPinCountdownInterval = null;

function closeEmailPinModal() {
    const modal = document.getElementById('emailPinModal');
    if (modal) modal.classList.remove('active');
    if (emailPinCountdownInterval) {
        clearInterval(emailPinCountdownInterval);
        emailPinCountdownInterval = null;
    }
}

function startEmailPinCountdown(expiresAt) {
    if (emailPinCountdownInterval) {
        clearInterval(emailPinCountdownInterval);
        emailPinCountdownInterval = null;
    }
    function tick() {
        const el = document.getElementById('emailPinTimerText');
        if (!el) return;
        const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
        const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
        const secs = String(remaining % 60).padStart(2, '0');
        if (remaining > 0) {
            el.textContent = `⏳ Código válido por: ${mins}:${secs}`;
            el.style.color = remaining <= 60 ? '#ff5252' : 'var(--gold)';
        } else {
            el.textContent = '⚠️ El código PIN ha expirado. Haz clic en "Reenviar PIN".';
            el.style.color = '#ff5252';
            clearInterval(emailPinCountdownInterval);
            emailPinCountdownInterval = null;
        }
    }
    tick();
    emailPinCountdownInterval = setInterval(tick, 1000);
}

function renderEmailPinModal() {
    const content = document.getElementById('emailPinModalContent');
    if (!content || !pendingPinRegistration) return;
    const payload = pendingPinRegistration.payload;

    let itemsHtml = '';
    payload.items.forEach((item, idx) => {
        itemsHtml += `
        <div style="border:1px solid rgba(0,229,255,0.25);border-radius:8px;padding:12px;margin-bottom:12px;background:rgba(0,0,0,0.3);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="color:var(--cyan-neon);font-size:0.9rem;">👤 ${escapeHtml(item.label)}</strong>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" style="padding:4px 8px;font-size:0.75rem;background:rgba(255,184,0,0.12);border:1px solid rgba(255,184,0,0.4);color:var(--gold);" onclick="toggleEditPinEmail(${idx})">
                ✏️ Corregir correo
              </button>
              <button type="button" class="btn btn-sm" id="resend-pin-btn-${idx}" style="padding:4px 8px;font-size:0.75rem;background:rgba(0,229,255,0.12);border:1px solid rgba(0,229,255,0.4);color:var(--cyan-neon);" onclick="resendSinglePin(${idx})">
                🔄 Reenviar PIN
              </button>
            </div>
          </div>
          <div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:8px;">
            Correo: <span id="pin-email-display-${idx}" style="color:#fff;font-weight:600;">${escapeHtml(item.email)}</span>
          </div>
          <div id="pin-edit-box-${idx}" style="display:none;margin-bottom:10px;padding:8px;border-radius:6px;background:rgba(255,184,0,0.06);border:1px dashed rgba(255,184,0,0.35);">
            <label style="font-size:0.78rem;color:var(--gold);display:block;margin-bottom:4px;">Nuevo correo electrónico:</label>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <input type="email" class="form-control" id="pin-edit-input-${idx}" value="${escapeHtml(item.email)}" style="flex:1;min-width:180px;padding:6px 10px;font-size:0.85rem;">
              <button type="button" class="btn btn-gold btn-sm" onclick="saveAndResendPinEmail(${idx})">💾 Guardar y Enviar PIN</button>
            </div>
          </div>
          <input type="text" inputmode="numeric" maxlength="6" class="form-control" id="pin-code-input-${idx}" placeholder="Ingresa el PIN de 6 dígitos" style="letter-spacing:3px;font-weight:700;text-align:center;">
        </div>
      `;
    });

    content.innerHTML = `
      <h3 style="color:var(--cyan-neon);font-family:'Orbitron',sans-serif;margin-bottom:8px;">🔐 VERIFICACIÓN DE CORREO</h3>
      <p style="font-size:0.88rem;color:var(--text-muted);margin-bottom:10px;">
        Hemos enviado un código PIN de 6 dígitos ${payload.items.length > 1 ? 'a cada correo registrado' : 'a tu correo'}. Ingrésalo para completar tu inscripción.
      </p>
      <div id="emailPinTimerText" style="font-size:0.9rem;font-weight:700;margin-bottom:14px;text-align:center;padding:8px;border-radius:6px;background:rgba(255,184,0,0.08);border:1px solid rgba(255,184,0,0.25);"></div>
      <div style="max-height:340px;overflow-y:auto;padding-right:4px;">
        ${itemsHtml}
      </div>
      <button type="button" class="btn btn-gold" id="confirmPinRegisterBtn" style="width:100%;margin-top:12px;font-size:1rem;" onclick="confirmEmailPinAndRegister()">
        ✅ VERIFICAR PIN Y COMPLETAR REGISTRO
      </button>
    `;

    startEmailPinCountdown(pendingPinRegistration.expiresAt);
}

function toggleEditPinEmail(idx) {
    const box = document.getElementById(`pin-edit-box-${idx}`);
    if (!box) return;
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
}

function updateItemEmailInPayload(idx, newEmail) {
    if (!pendingPinRegistration) return;
    const payload = pendingPinRegistration.payload;
    const item = payload.items[idx];
    if (!item) return;
    item.email = newEmail;

    if (item.inputId) {
        const formInput = document.getElementById(item.inputId);
        if (formInput) formInput.value = newEmail;
    }

    if (payload.tipo === '1v1') {
        payload.email = newEmail;
        if (payload.lider) payload.lider.email = newEmail;
        if (Array.isArray(payload.miembros) && payload.miembros[0]) payload.miembros[0].email = newEmail;
    } else {
        if (typeof item.memberIndex === 'number' && payload.miembros[item.memberIndex]) {
            payload.miembros[item.memberIndex].email = newEmail;
            if (item.memberIndex === 0) {
                payload.lider.email = newEmail;
                payload.email = newEmail;
            }
        }
        if (typeof item.suplenteIndex === 'number' && payload.suplentes[item.suplenteIndex]) {
            payload.suplentes[item.suplenteIndex].email = newEmail;
        }
    }
}

function saveAndResendPinEmail(idx) {
    if (!pendingPinRegistration) return;
    const payload = pendingPinRegistration.payload;
    const item = payload.items[idx];
    const input = document.getElementById(`pin-edit-input-${idx}`);
    if (!item || !input) return;

    const newEmail = input.value.trim();
    if (!isValidEmailAddress(newEmail)) {
        showToast('Ingresa un correo electrónico válido (ej: nombre@gmail.com)', 'error');
        return;
    }

    const newKey = newEmail.toLowerCase();
    for (let i = 0; i < payload.items.length; i++) {
        if (i !== idx && payload.items[i].email.trim().toLowerCase() === newKey) {
            showToast(`El correo "${newEmail}" ya está asignado a otro integrante.`, 'error');
            return;
        }
    }

    const oldEmail = item.email;
    showToast(`Enviando nuevo código PIN a ${newEmail}...`, 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                updateItemEmailInPayload(idx, newEmail);
                const disp = document.getElementById(`pin-email-display-${idx}`);
                if (disp) disp.textContent = newEmail;
                const box = document.getElementById(`pin-edit-box-${idx}`);
                if (box) box.style.display = 'none';
                const pinInput = document.getElementById(`pin-code-input-${idx}`);
                if (pinInput) pinInput.value = '';
                pendingPinRegistration.expiresAt = Date.now() + ((r.expiresInSeconds || 300) * 1000);
                startEmailPinCountdown(pendingPinRegistration.expiresAt);
                showToast(`Nuevo PIN enviado a ${newEmail} (válido 5 min) ✉️`, 'success');
            } else {
                showToast((r && r.message) || 'No se pudo enviar el nuevo PIN', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .reenviarPinRegistro(payload.torneoId, payload.tipo, newEmail, oldEmail, item.label);
}

function resendSinglePin(idx) {
    if (!pendingPinRegistration) return;
    const payload = pendingPinRegistration.payload;
    const item = payload.items[idx];
    if (!item) return;

    const btn = document.getElementById(`resend-pin-btn-${idx}`);
    if (btn) btn.disabled = true;

    showToast(`Reenviando PIN a ${item.email}...`, 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (btn) btn.disabled = false;
            if (r && r.success) {
                const pinInput = document.getElementById(`pin-code-input-${idx}`);
                if (pinInput) pinInput.value = '';
                pendingPinRegistration.expiresAt = Date.now() + ((r.expiresInSeconds || 300) * 1000);
                startEmailPinCountdown(pendingPinRegistration.expiresAt);
                showToast(`PIN reenviado a ${item.email} (válido 5 min) ✉️`, 'success');
            } else {
                showToast((r && r.message) || 'No se pudo reenviar el PIN', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) btn.disabled = false;
            showToast('Error: ' + e.message, 'error');
        })
        .reenviarPinRegistro(payload.torneoId, payload.tipo, item.email, item.email, item.label);
}

function confirmEmailPinAndRegister() {
    if (!pendingPinRegistration) return;
    const payload = pendingPinRegistration.payload;
    const pinCodes = {};

    for (let i = 0; i < payload.items.length; i++) {
        const item = payload.items[i];
        const pinEl = document.getElementById(`pin-code-input-${i}`);
        const pinVal = pinEl ? pinEl.value.trim() : '';
        if (!/^\d{6}$/.test(pinVal)) {
            showToast(`Ingresa el código PIN de 6 dígitos enviado a ${item.email}`, 'error');
            if (pinEl) pinEl.focus();
            return;
        }
        pinCodes[item.email.trim().toLowerCase()] = pinVal;
    }

    const btn = document.getElementById('confirmPinRegisterBtn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Verificando y completando registro...';
    }

    google.script.run
        .withSuccessHandler(r => {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '✅ VERIFICAR PIN Y COMPLETAR REGISTRO';
            }
            if (r && r.success) {
                closeEmailPinModal();
                pendingPinRegistration = null;
                const msg = payload.tipo === '1v1'
                    ? `¡Registro exitoso! Cupos restantes: ${r.cuposRestantes} — Revisa tu correo ✉️`
                    : `¡Equipo ${payload.teamName} registrado con éxito! Cupos restantes: ${r.cuposRestantes} — Revisa los correos ✉️`;
                showToast(msg, 'success');
                loadTorneoRegistro();
                loadHistorial();
            } else {
                showToast((r && r.message) || 'No se pudo verificar el código PIN', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '✅ VERIFICAR PIN Y COMPLETAR REGISTRO';
            }
            showToast('Error: ' + e.message, 'error');
        })
        .registrarEnTorneo(
            payload.torneoId,
            payload.teamName,
            payload.tipo,
            payload.lider,
            payload.miembros,
            payload.telefono,
            payload.email,
            payload.suplentes,
            pinCodes
        );
}

function startEmailPinVerificationFlow(payload) {
    showToast('Validando datos y enviando código PIN al correo...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                pendingPinRegistration = {
                    payload: payload,
                    expiresAt: Date.now() + ((r.expiresInSeconds || 300) * 1000)
                };
                renderEmailPinModal();
                const modal = document.getElementById('emailPinModal');
                if (modal) modal.classList.add('active');
                showToast('Código PIN enviado. Revisa tu bandeja de entrada o spam ✉️', 'success');
            } else {
                showToast((r && r.message) || 'No se pudo iniciar la verificación', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .iniciarVerificacionRegistro(
            payload.torneoId,
            payload.teamName,
            payload.tipo,
            payload.lider,
            payload.miembros,
            payload.telefono,
            payload.email,
            payload.suplentes
        );
}

function submitRegistro1v1(torneoId) {
    if (!currentUser || !currentUser.email) {
        showToast('Debes iniciar sesión con tu cuenta para inscribirte en el torneo', 'error');
        openUserAuthModal(() => loadTorneoRegistro());
        return;
    }

    const nombre = document.getElementById(`reg-nombre-${torneoId}`).value.trim();
    const nick = document.getElementById(`reg-nick-${torneoId}`).value.trim();
    const rawGameId = document.getElementById(`reg-gameid-${torneoId}`).value.trim();
    const telEl = document.getElementById(`reg-tel-${torneoId}`);
    const telefono = telEl ? telEl.value.trim() : '';

    if (!nombre || !nick || !rawGameId) {
        showToast('Completa tu nombre, nick e ID del juego', 'error');
        return;
    }

    const gameId = parseAndNormalizeMLBBId(rawGameId);
    if (!gameId) {
        showToast('ID de Mobile Legends inválido. Usa el formato ID_JUGADOR (ID_SERVIDOR), solo números y entre paréntesis. Ej: 123456789 (1234)', 'error');
        return;
    }

    if (!telefono) {
        showToast('Ingresa un número de teléfono / WhatsApp de contacto', 'error');
        return;
    }

    const emailEl = document.getElementById(`reg-email-${torneoId}`);
    const email = (emailEl ? emailEl.value.trim() : '') || String(currentUser.email || '').trim();

    if (!isValidEmailAddress(email)) {
        showToast('Tu cuenta debe tener un correo electrónico válido (ej: tucorreo@gmail.com)', 'error');
        return;
    }

    const lider = { nombre, nick, gameId, telefono, email };
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                let updatedSession = false;
                if (!currentUser.gameId) {
                    currentUser.gameId = gameId;
                    updatedSession = true;
                }
                if (!currentUser.telefono) {
                    currentUser.telefono = telefono;
                    updatedSession = true;
                }
                if (updatedSession) saveUserSession(currentUser);

                showToast(`¡Registro 1 vs 1 exitoso! Cupos restantes: ${r.cuposRestantes} — Revisa tu correo y notificaciones ✉️`, 'success');
                loadTorneoRegistro();
                loadHistorial();
                loadInitialData();
            } else {
                showToast((r && r.message) || 'No se pudo completar tu registro', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .registrarEnTorneo(
            torneoId,
            '',
            '1v1',
            lider,
            [lider],
            telefono,
            email,
            [],
            {}
        );
}

function submitRegistroTeam(torneoId, tipo) {
    if (!currentUser || !currentUser.email) {
        showToast('Debes iniciar sesión para registrar a tu equipo', 'error');
        openUserAuthModal(() => loadTorneoRegistro());
        return;
    }

    const leaderGid = parseAndNormalizeMLBBId(currentUser.gameId);
    if (!leaderGid) {
        showToast(`Al usuario ${currentUser.nombre || currentUser.nick} (${currentUser.nick || currentUser.email}) no se le permite registrar porque no completó la información de GameID en su perfil.`, 'error');
        return;
    }

    const teamName = document.getElementById(`reg-team-${torneoId}`).value.trim();
    const telEl = document.getElementById(`reg-tel-${torneoId}`);
    const telefono = telEl ? telEl.value.trim() : '';

    if (!teamName) {
        showToast('Por favor escribe el nombre de tu equipo', 'error');
        return;
    }
    if (!telefono) {
        showToast('Ingresa el número de WhatsApp de contacto del líder', 'error');
        return;
    }

    const state = _ensureTeamRegState(torneoId, tipo);
    const extraTitulares = tipo === '3v3' ? 2 : 4;
    const titularesIds = [];

    for (let i = 0; i < extraTitulares; i++) {
        const p = state.titulares[i];
        if (!p) {
            showToast(`Debes seleccionar obligatoriamente al Titular #${i + 2} desde la lista de usuarios registrados.`, 'error');
            return;
        }
        if (!p.hasValidGameId) {
            showToast(`Al usuario ${p.nombre} (${p.nick}) no se le permite registrar porque no completó la información de GameID en su perfil.`, 'error');
            return;
        }
        titularesIds.push(p.id);
    }

    const suplentesIds = [];
    for (let s = 0; s < state.suplentes.length; s++) {
        const p = state.suplentes[s];
        if (!p) continue;
        if (!p.hasValidGameId) {
            showToast(`Al usuario ${p.nombre} (${p.nick}) no se le permite registrar porque no completó la información de GameID en su perfil.`, 'error');
            return;
        }
        suplentesIds.push(p.id);
    }

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                delete window._teamRegState[torneoId];
                showToast(`¡Equipo "${teamName}" inscrito! Se notificó por correo y app a cada integrante.`, 'success');
                loadTorneoRegistro();
                loadInitialData();
            } else {
                showToast((r && r.message) || 'No se pudo completar el registro del equipo', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .registrarEquipoRegistrados(torneoId, teamName, tipo, currentUser.email, telefono, titularesIds, suplentesIds);
}

// ---- CUENTA REGRESIVA UNIVERSAL Y SEGURA ----
function startCountdown(elementId, fecha, hora) {
    const container = document.getElementById(elementId);
    if (!container) return;

    let targetDate;
    if (fecha && hora) {
        targetDate = new Date(`${fecha}T${hora}:00`);
    } else if (fecha) {
        targetDate = new Date(`${fecha}T00:00:00`);
    } else {
        container.innerHTML = '<p class="text-gold">Fecha y hora por definir</p>';
        return;
    }

    function update() {
        const now = new Date();
        const diff = targetDate.getTime() - now.getTime();

        if (isNaN(diff)) {
            container.innerHTML = '<p class="text-gold">Fecha por definir</p>';
            return;
        }

        if (diff <= 0) {
            container.innerHTML = `
        <div style="text-align:center;">
          <p class="text-cyan" style="font-size:1.25rem;font-weight:800;margin-bottom:10px;">🎮 ¡LOS REGISTROS YA ESTÁN ABIERTOS!</p>
          <button type="button" class="btn btn-gold" onclick="loadTorneoRegistro();showSection('torneo');">⚡ INSCRIBIRSE AHORA</button>
        </div>
      `;
            return;
        }

        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const secs = Math.floor((diff % (1000 * 60)) / 1000);

        container.innerHTML = `
      <div class="countdown-item"><span class="countdown-number">${String(days).padStart(2, '0')}</span><span class="countdown-label">Días</span></div>
      <div class="countdown-item"><span class="countdown-number">${String(hours).padStart(2, '0')}</span><span class="countdown-label">Horas</span></div>
      <div class="countdown-item"><span class="countdown-number">${String(mins).padStart(2, '0')}</span><span class="countdown-label">Min</span></div>
      <div class="countdown-item"><span class="countdown-number">${String(secs).padStart(2, '0')}</span><span class="countdown-label">Seg</span></div>
    `;
    }

    update();
    const id = setInterval(update, 1000);
    countdownIntervals.push(id);
}

// ---- CHAT GLOBAL ----
function loadChat() {
    const gate = document.getElementById('chatAuthGate');
    const wrap = document.getElementById('chatMainWrap');

    if (!isUserAuthorized()) {
        if (wrap) wrap.style.display = 'none';
        if (chatRefreshInterval) {
            clearInterval(chatRefreshInterval);
            chatRefreshInterval = null;
        }
        renderAuthGate(
            'chatAuthGate',
            '🔒 INICIA SESIÓN PARA USAR EL CHAT GLOBAL',
            'Solo los jugadores registrados pueden participar en el Chat Global de CoreInvaders.',
            () => loadChat()
        );
        return;
    }

    if (gate) gate.innerHTML = '';
    if (wrap) wrap.style.display = 'block';

    const nickInput = document.getElementById('chatNickname');
    if (nickInput) {
        if (currentUser) {
            nickInput.value = currentUser.nick || currentUser.nombre || '';
            nickInput.readOnly = true;
        } else if (isAdmin && adminInfo) {
            nickInput.value = `[Staff] ${adminInfo.nombre || 'Admin'}`;
            nickInput.readOnly = false;
        }
    }

    if (typeof google === 'undefined') return;
    google.script.run
        .withSuccessHandler(messages => {
            const chatBox = document.getElementById('chatBox');
            if (!chatBox) return;
            if (!messages || messages.length === 0) {
                chatBox.innerHTML = '<p class="text-center text-muted" style="margin-top:190px;">No hay mensajes aún. ¡Sé el primero en saludar al clan!</p>';
                return;
            }
            chatBox.innerHTML = messages.map(m => `
        <div class="chat-message">
          <div class="chat-avatar">${m.avatar || '⚔️'}</div>
          <div class="chat-bubble">
            <div class="chat-user">${escapeHtml(m.usuario)}</div>
            <div class="chat-text">${escapeHtml(m.mensaje)}</div>
            <div class="chat-time">${m.fecha ? new Date(m.fecha).toLocaleDateString('es-ES') + ' ' + new Date(m.fecha).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : ''}</div>
          </div>
        </div>
      `).join('');
            chatBox.scrollTop = chatBox.scrollHeight;
        })
        .withFailureHandler(e => console.warn('Chat error:', e))
        .getChatMessages(60);

    if (chatRefreshInterval) clearInterval(chatRefreshInterval);
    chatRefreshInterval = setInterval(() => {
        if (currentSection === 'chat' && isUserAuthorized()) loadChat();
    }, 10000);
}

function sendChat() {
    if (!isUserAuthorized()) {
        showToast('Inicia sesión para enviar mensajes en el chat', 'error');
        openUserAuthModal(() => loadChat());
        return;
    }

    const nickEl = document.getElementById('chatNickname');
    const nickname = currentUser
        ? (currentUser.nick || currentUser.nombre || '').trim()
        : (nickEl ? nickEl.value.trim() : '');
    const message = document.getElementById('chatInput').value.trim();

    if (!nickname) {
        showToast('Configura tu nick de jugador en tu perfil para chatear', 'error');
        return;
    }
    if (!message) {
        showToast('Escribe un mensaje para enviar', 'error');
        return;
    }

    const avatars = ['⚔️', '🛡️', '🗡️', '🔮', '🏹', '💚', '🎮', '👾', '🐉', '⭐'];
    const avatar = avatars[Math.floor(Math.random() * avatars.length)];

    const senderEmail = (currentUser && currentUser.email) || (adminInfo && adminInfo.email) || '';
    if (!senderEmail) {
        showToast('Debes iniciar sesión como usuario registrado para chatear', 'error');
        openUserAuthModal(() => loadChat());
        return;
    }

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success === false) {
                showToast(r.message || 'Debes iniciar sesión para chatear', 'error');
                openUserAuthModal(() => loadChat());
                return;
            }
            document.getElementById('chatInput').value = '';
            loadChat();
        })
        .withFailureHandler(e => showToast('Error al enviar mensaje: ' + e.message, 'error'))
        .sendChatMessage(nickname, message, avatar, senderEmail);
}

// ---- ADMIN LOGIN / LOGOUT (UNIFICADO CON USUARIO Y ROLES) ----
function openLoginModal() {
    closeMobileMenu();
    if (currentUser) {
        _syncAdminRoleFromUser(currentUser);
        if (isAdmin && currentUser.adminToken) {
            showSection('admin');
            return;
        }
        if (isAdmin && !currentUser.adminToken) {
            showToast('Por seguridad, inicia sesión para validar tu acceso administrativo.', 'info');
            openUserAuthModal(() => {
                if (isAdmin) showSection('admin');
            }, 'login');
            return;
        }
        showToast('Tu cuenta no tiene rol de Moderador o Administrador', 'info');
        return;
    }
    openUserAuthModal(() => {
        if (isAdmin) {
            showSection('admin');
        }
    }, 'login');
}

function closeLoginModal() {
    const modal = document.getElementById('loginModal');
    if (modal) modal.classList.remove('active');
}

function loginAdmin() {
    const emailEl = document.getElementById('adminUser');
    const passEl = document.getElementById('adminPass');
    const email = emailEl ? emailEl.value.trim() : '';
    const password = passEl ? passEl.value.trim() : '';

    if (!email || !password) {
        showToast('Ingresa usuario y contraseña', 'error');
        return;
    }

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                isAdmin = true;
                adminRol = r.rol || 'admin';
                adminInfo = r;
                if (r.user) saveUserSession(r.user);
                if (emailEl) emailEl.value = '';
                if (passEl) passEl.value = '';
                closeLoginModal();
                showToast(`¡Bienvenido ${adminRol === 'moderador' ? 'Moderador' : 'Administrador'} ${r.nombre}!`, 'success');
                showSection('admin');
                _applyRolUI();
                loadAdminData();
            } else {
                showToast((r && r.message) || 'Usuario o contraseña incorrectos', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error de autenticación: ' + e.message, 'error'))
        .loginAdmin(email, password);
}

function logoutAdmin() {
    logoutUser();
}

// ---- ADMIN TABS ----
function showAdminTab(tabId, btn) {
    if (!isAdmin) {
        showToast('No tienes permisos de administración', 'error');
        showSection('inicio');
        return;
    }
    if (adminRol === 'moderador' && (tabId === 'admin-moderadores' || tabId === 'admin-notificaciones' || tabId === 'admin-config')) {
        showToast('Tu rol de Moderador solo tiene acceso a Torneos, Noticias, Banners y Solicitudes del Clan', 'error');
        return;
    }

    document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.admin-nav-item').forEach(b => b.classList.remove('active'));
    const target = document.getElementById(tabId);
    if (target) target.classList.add('active');
    if (btn) btn.classList.add('active');

    if (tabId === 'admin-torneos') loadAdminTorneos();
    else if (tabId === 'admin-noticias') loadAdminNoticias();
    else if (tabId === 'admin-banners') loadAdminBanners();
    else if (tabId === 'admin-clan') loadAdminClan();
    else if (tabId === 'admin-moderadores') loadAdminModeradores();
    else if (tabId === 'admin-notificaciones') loadAdminNotificaciones();
    else if (tabId === 'admin-config') loadAdminConfig();
}

function loadAdminData() {
    const firstTabBtn = document.querySelector('.admin-nav-item');
    showAdminTab('admin-torneos', firstTabBtn);
}

function _applyRolUI() {
    // Badge de usuario
    const badge = document.getElementById('adminUserBadge');
    if (badge && adminInfo) {
        const rolLabel = adminRol === 'moderador' ? 'Moderador' : 'Administrador';
        const rolClass = adminRol === 'moderador' ? 'badge-role-mod' : 'badge-role-admin';
        badge.innerHTML = `<span style="font-size:1.2rem;">👤</span><span style="color:var(--text-primary);font-weight:700;">${escapeHtml(adminInfo.nombre)}</span><span class="badge-role ${rolClass}">${rolLabel}</span>`;
        const firmaEl = document.getElementById('comunicadoInlineFirma');
        if (firmaEl) {
            firmaEl.textContent = `${rolLabel} ${adminInfo.nombre} de Core Invader Team`;
        }
    }
    // Ocultar items solo-admin para moderadores
    document.querySelectorAll('.admin-nav-item[data-role="admin-only"]').forEach(el => {
        if (adminRol === 'moderador') el.classList.add('hidden-mod');
        else el.classList.remove('hidden-mod');
    });
}

// ---- ADMIN: GESTIÓN DE TORNEOS ----
function crearTorneo() {
    const nombre = document.getElementById('torneoNombre').value.trim();
    const tipo = document.getElementById('torneoTipo').value;
    const estado = document.getElementById('torneoEstado').value;
    const fecha = document.getElementById('torneoFecha').value;
    const hora = document.getElementById('torneoHora').value;

    if (!nombre) {
        showToast('Escribe el nombre del torneo', 'error');
        return;
    }

    showToast('Guardando torneo en base de datos...', 'info');

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('¡Torneo creado y publicado con éxito!', 'success');
                document.getElementById('torneoNombre').value = '';
                document.getElementById('torneoFecha').value = '';
                document.getElementById('torneoHora').value = '';
                loadAdminTorneos();
                loadInitialData();
                loadHistorial();
                loadTorneoRegistro();
            } else {
                showToast((r && r.message) || 'Error al guardar torneo', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .crearTorneo(nombre, tipo, estado, fecha, hora);
}

function abrirEditarTorneo(id, nombre, tipo, estado, fechaApertura, horaApertura) {
    const content = document.getElementById('editModalContent');
    if (!content) return;
    content.innerHTML = `
        <h2 style="font-family:'Orbitron';color:var(--gold);font-size:1rem;margin-bottom:16px;">✏️ EDITAR TORNEO</h2>
        <div class="form-group">
            <label>Nombre del Torneo</label>
            <input type="text" class="form-control" id="editTorneoNombre" value="${escapeHtml(nombre)}">
        </div>
        <div class="form-group">
            <label>Tipo</label>
            <select class="form-control" id="editTorneoTipo">
                <option value="1v1" ${tipo === '1v1' ? 'selected' : ''}>⚔️ 1 vs 1</option>
                <option value="3v3" ${tipo === '3v3' ? 'selected' : ''}>👥 3 vs 3</option>
                <option value="5v5" ${tipo === '5v5' ? 'selected' : ''}>🏟️ 5 vs 5</option>
            </select>
        </div>
        <div class="form-group">
            <label>Estado</label>
            <select class="form-control" id="editTorneoEstado">
                <option value="activo" ${estado === 'activo' ? 'selected' : ''}>✅ Activo</option>
                <option value="proximamente" ${estado === 'proximamente' ? 'selected' : ''}>🕐 Próximamente</option>
                <option value="cerrado" ${estado === 'cerrado' ? 'selected' : ''}>❌ Cerrado</option>
                <option value="en curso" ${estado === 'en curso' ? 'selected' : ''}>⚔️ En Curso</option>
                <option value="finalizado" ${estado === 'finalizado' ? 'selected' : ''}>🏆 Finalizado</option>
            </select>
        </div>
        <div class="form-group">
            <label>Fecha Apertura</label>
            <input type="date" class="form-control" id="editTorneoFecha" value="${escapeHtml(fechaApertura || '')}">
        </div>
        <div class="form-group">
            <label>Hora Apertura</label>
            <input type="time" class="form-control" id="editTorneoHora" value="${escapeHtml(horaApertura || '')}">
        </div>
        <button type="button" class="btn btn-gold" style="width:100%;margin-top:8px;" onclick="confirmarEditarTorneo('${id}')">
            💾 GUARDAR CAMBIOS
        </button>
    `;
    openEditModal();
}

function confirmarEditarTorneo(id) {
    const nombre = document.getElementById('editTorneoNombre').value.trim();
    const tipo = document.getElementById('editTorneoTipo').value;
    const estado = document.getElementById('editTorneoEstado').value;
    const fecha = document.getElementById('editTorneoFecha').value;
    const hora = document.getElementById('editTorneoHora').value;
    if (!nombre) { showToast('El nombre no puede estar vacío', 'error'); return; }
    showToast('Guardando cambios...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('¡Torneo actualizado!', 'success');
                closeEditModal();
                loadAdminTorneos(); loadInitialData(); loadHistorial();
            } else {
                showToast((r && r.message) || 'Error al editar', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .editarTorneo(id, nombre, tipo, estado, fecha, hora);
}

function cambiarEstado(id, nuevoEstado) {
    showToast('Actualizando estado...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(`Estado cambiado a: ${nuevoEstado}`, 'success');
                loadAdminTorneos();
                loadInitialData();
                loadTorneoRegistro();
            } else {
                showToast('Error al cambiar estado', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .cambiarEstadoTorneo(id, nuevoEstado);
}

function loadAdminTorneos() {
    google.script.run
        .withSuccessHandler(torneos => {
            const container = document.getElementById('adminTorneosList');
            const selectCom = document.getElementById('comunicadoTorneoSelect');
            if (selectCom) {
                const activos = (torneos || []).filter(t => t.estado === 'activo' || t.estado === 'en curso');
                if (activos.length === 0) {
                    selectCom.innerHTML = '<option value="">No hay torneos activos o en curso actualmente</option>';
                } else {
                    selectCom.innerHTML = activos.map(t =>
                        `<option value="${escapeHtml(t.id)}">${escapeHtml(t.nombre)} (${escapeHtml(t.tipo)} - ${escapeHtml(t.estado)})</option>`
                    ).join('');
                }
            }
            if (!container) return;
            if (!torneos || torneos.length === 0) {
                container.innerHTML = '<p class="text-muted">No hay torneos registrados en la base de datos.</p>';
                return;
            }
            container.innerHTML = `
        <table class="admin-table">
          <thead>
            <tr><th>Nombre</th><th>Tipo</th><th>Estado</th><th>Apertura</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            ${torneos.map(t => {
                const statusClass = t.estado === 'activo' ? 'status-activo' :
                    t.estado === 'proximamente' ? 'status-proximamente' :
                        t.estado === 'en curso' ? 'status-encurso' :
                            t.estado === 'finalizado' ? 'status-finalizado' : 'status-cerrado';
                return `
                <tr>
                  <td style="color:var(--text-primary);font-weight:700;">${escapeHtml(t.nombre)}</td>
                  <td><span class="badge badge-cyan">${t.tipo}</span></td>
                  <td><span class="tournament-status ${statusClass}">${t.estado}</span></td>
                  <td>${t.fechaApertura || '-'} ${t.horaApertura || ''}</td>
                  <td>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">
                      <button type="button" class="btn btn-sm btn-outline" title="Ver Detalle" onclick="openTorneoDetalle('${t.id}')">👁️ Detalle</button>
                      ${(t.estado === 'activo' || t.estado === 'en curso') ? `<button type="button" class="btn btn-sm btn-cyan" title="Enviar mensaje por correo a todos los participantes" onclick="abrirComunicadoTorneo('${t.id}','${escapeHtml(t.nombre).replace(/'/g, "\\'")}','${t.tipo}')">📢 Comunicado</button>` : ''}
                      <button type="button" class="btn btn-sm" style="background:rgba(255,171,0,0.15);border:1px solid var(--gold);color:var(--gold);" onclick="abrirEditarTorneo('${t.id}','${escapeHtml(t.nombre).replace(/'/g, "\\'")}','${t.tipo}','${t.estado}','${t.fechaApertura || ''}','${t.horaApertura || ''}')">✏️ Editar</button>
                      ${t.estado !== 'activo' && t.estado !== 'en curso' && t.estado !== 'finalizado' ? `<button type="button" class="btn btn-sm" style="background:#00e676;color:#000;font-weight:700;" onclick="cambiarEstado('${t.id}', 'activo')">✅ Activar</button>` : ''}
                      ${t.estado !== 'proximamente' && t.estado !== 'en curso' && t.estado !== 'finalizado' ? `<button type="button" class="btn btn-sm" style="background:#ffab00;color:#000;font-weight:700;" onclick="cambiarEstado('${t.id}', 'proximamente')">🕐 Próximo</button>` : ''}
                      ${t.estado === 'activo' ? `<button type="button" class="btn btn-sm" style="background:#555;color:#fff;" onclick="cambiarEstado('${t.id}', 'cerrado')">🔒 Cerrar</button>` : ''}
                      ${t.estado !== 'en curso' && t.estado !== 'finalizado' ? `<button type="button" class="btn btn-sm btn-danger" onclick="eliminarTorneo('${t.id}')">🗑️</button>` : ''}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
        })
        .withFailureHandler(e => showToast('Error al cargar torneos: ' + e.message, 'error'))
        .getTorneos();
}

function eliminarTorneo(id) {
    if (!confirm('¿Estás seguro de eliminar este torneo? Se borrarán sus registros.')) return;
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('Torneo eliminado', 'success');
                loadAdminTorneos();
                loadInitialData();
                loadHistorial();
                loadTorneoRegistro();
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .eliminarTorneo(id);
}

function verRegistros(torneoId, nombre) {
    google.script.run
        .withSuccessHandler(registros => {
            let html = `<div class="card mb-20" style="margin-top:20px;border-left:4px solid var(--gold);padding:18px;">
        <h3 style="color:var(--gold);font-family:'Orbitron';font-size:1rem;margin-bottom:12px;">📋 Participantes Inscritos: ${escapeHtml(nombre)} (${registros.length}/8 Cupos)</h3>`;
            if (!registros || registros.length === 0) {
                html += '<p class="text-muted">Aún no hay ningún participante inscrito en este torneo.</p>';
            } else {
                html += registros.map((r, i) => {
                    const telClean = (r.telefono || '').replace(/\D/g, '');
                    const telBadge = r.telefono ? `
                          <a href="https://wa.me/${telClean}" target="_blank" class="badge badge-gold" style="text-decoration:none;display:inline-flex;align-items:center;gap:4px;margin-left:8px;font-size:0.75rem;">
                            💬 WhatsApp: ${escapeHtml(r.telefono)}
                          </a>
                        ` : '';

                    const miembros = (r.miembros || []).map(m =>
                        `<span class="badge badge-cyan" style="margin:3px 2px;">👤 ${escapeHtml(m.nick)} (ID: ${escapeHtml(m.gameId)}) - ${escapeHtml(m.nombre)}</span>`
                    ).join(' ');
                    return `
            <div style="background:rgba(0,0,0,0.3);padding:12px;border-radius:8px;margin-bottom:8px;border:1px solid rgba(0,229,255,0.1);">
              <div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;">
                <strong class="text-cyan">#${i + 1} ${r.nombreEquipo ? 'Equipo: ' + escapeHtml(r.nombreEquipo) : 'Participante Individual'}</strong>
                ${telBadge}
              </div>
              <div class="mt-20">${miembros}</div>
            </div>
          `;
                }).join('');
            }
            html += '</div>';
            const list = document.getElementById('adminTorneosList');
            if (list) list.innerHTML += html;
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .getRegistrosTorneo(torneoId);
}

// ---- ADMIN NOTICIAS ----
function crearNoticia() {
    const titulo = document.getElementById('noticiaTitulo').value.trim();
    const contenido = document.getElementById('noticiaContenido').value.trim();
    const imagenURL = document.getElementById('noticiaImagen').value.trim();
    const videoURL = document.getElementById('noticiaVideo').value.trim();

    if (!titulo || !contenido) {
        showToast('Título y contenido son requeridos', 'error');
        return;
    }

    const autor = adminInfo ? adminInfo.nombre : 'Admin';

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('¡Noticia publicada con éxito!', 'success');
                document.getElementById('noticiaTitulo').value = '';
                document.getElementById('noticiaContenido').value = '';
                document.getElementById('noticiaImagen').value = '';
                document.getElementById('noticiaVideo').value = '';
                loadAdminNoticias();
                loadInitialData();
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .crearNoticia(titulo, contenido, imagenURL, videoURL, autor);
}

function loadAdminNoticias() {
    google.script.run
        .withSuccessHandler(noticias => {
            const container = document.getElementById('adminNoticiasList');
            if (!container) return;
            if (!noticias || noticias.length === 0) {
                container.innerHTML = '<p class="text-muted">No hay noticias publicadas.</p>';
                return;
            }
            container.innerHTML = noticias.map(n => `
        <div class="card mb-20" style="border-left:3px solid var(--cyan-neon);padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
            <div style="flex:1;">
              <strong class="text-cyan">${escapeHtml(n.titulo)}</strong>
              <div class="text-muted" style="font-size:0.8rem;">📅 ${n.fecha || ''}</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button type="button" class="btn btn-sm btn-outline" onclick="abrirEditarNoticia('${n.id}','${escapeHtml(n.titulo).replace(/'/g, "\\'")}','${escapeHtml(n.contenido).replace(/'/g, "\\'")}','${escapeHtml(n.imagenURL || '')}','${escapeHtml(n.videoURL || '')}')">✏️</button>
              <button type="button" class="btn btn-sm btn-danger" onclick="eliminarNoticia('${n.id}')">🗑️</button>
            </div>
          </div>
          <p class="text-muted mt-20" style="font-size:0.88rem;">${escapeHtml(n.contenido).substring(0, 140)}...</p>
        </div>
      `).join('');
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .getNoticias();
}

function eliminarNoticia(id) {
    if (!confirm('¿Eliminar esta noticia?')) return;
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('Noticia eliminada', 'success');
                loadAdminNoticias();
                loadInitialData();
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .eliminarNoticia(id);
}

function abrirEditarNoticia(id, titulo, contenido, imagenURL, videoURL) {
    const content = document.getElementById('editModalContent');
    if (!content) return;
    content.innerHTML = `
        <h2 style="font-family:'Orbitron';color:var(--gold);font-size:1rem;margin-bottom:16px;">✏️ EDITAR NOTICIA</h2>
        <div class="form-group">
            <label>Título</label>
            <input type="text" class="form-control" id="editNoticiaTitulo" value="${titulo}">
        </div>
        <div class="form-group">
            <label>Contenido</label>
            <textarea class="form-control" id="editNoticiaContenido" rows="5">${contenido}</textarea>
        </div>
        <div class="form-group">
            <label>URL Imagen (opcional)</label>
            <input type="text" class="form-control" id="editNoticiaImagen" value="${imagenURL}">
        </div>
        <div class="form-group">
            <label>URL Video YouTube (opcional)</label>
            <input type="text" class="form-control" id="editNoticiaVideo" value="${videoURL}">
        </div>
        <button type="button" class="btn btn-gold" style="width:100%;margin-top:8px;" onclick="confirmarEditarNoticia('${id}')">
            💾 GUARDAR CAMBIOS
        </button>
    `;
    openEditModal();
}

function confirmarEditarNoticia(id) {
    const titulo = document.getElementById('editNoticiaTitulo').value.trim();
    const contenido = document.getElementById('editNoticiaContenido').value.trim();
    const imagenURL = document.getElementById('editNoticiaImagen').value.trim();
    const videoURL = document.getElementById('editNoticiaVideo').value.trim();
    if (!titulo) { showToast('El título no puede estar vacío', 'error'); return; }
    showToast('Guardando noticia...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('¡Noticia actualizada!', 'success');
                closeEditModal();
                loadAdminNoticias(); loadInitialData();
            } else {
                showToast((r && r.message) || 'Error al editar', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .editarNoticia(id, titulo, contenido, imagenURL, videoURL);
}

// ---- ADMIN BANNERS ----
function agregarBanner() {
    const url = document.getElementById('bannerURL').value.trim();
    const titulo = document.getElementById('bannerTitulo').value.trim();

    if (!url) {
        showToast('Ingresa la URL de la imagen del banner', 'error');
        return;
    }

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('Banner agregado con éxito', 'success');
                document.getElementById('bannerURL').value = '';
                document.getElementById('bannerTitulo').value = '';
                loadAdminBanners();
                loadInitialData();
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .addBanner(url, titulo);
}

function loadAdminBanners() {
    google.script.run
        .withSuccessHandler(banners => {
            const container = document.getElementById('adminBannersList');
            if (!container) return;
            if (!banners || banners.length === 0) {
                container.innerHTML = '<p class="text-muted">No hay banners configurados.</p>';
                return;
            }
            container.innerHTML = banners.map(b => `
        <div class="card mb-20" style="display:flex;gap:15px;align-items:center;flex-wrap:wrap;border-left:3px solid ${b.activo ? 'var(--green-neon)' : 'var(--red-neon)'};padding:14px;">
          <img src="${escapeHtml(b.imagenURL)}" style="width:110px;height:65px;object-fit:cover;border-radius:8px;" onerror="this.src='https://placehold.co/110x65?text=Error'">
          <div style="flex:1;min-width:140px;">
            <strong class="text-cyan">${escapeHtml(b.titulo || 'Banner sin título')}</strong>
            <div class="text-muted" style="font-size:0.8rem;">${b.activo ? '🟢 Activo' : '🔴 Inactivo'}</div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm btn-outline" onclick="toggleBanner('${b.id}')">${b.activo ? '⏸️ Pausar' : '▶️ Activar'}</button>
            <button type="button" class="btn btn-sm btn-danger" onclick="eliminarBanner('${b.id}')">🗑️</button>
          </div>
        </div>
      `).join('');
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .getBanners();
}

function toggleBanner(id) {
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(r.activo ? 'Banner activado' : 'Banner desactivado', 'success');
                loadAdminBanners();
                loadInitialData();
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .toggleBanner(id);
}

function eliminarBanner(id) {
    if (!confirm('¿Eliminar este banner?')) return;
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('Banner eliminado', 'success');
                loadAdminBanners();
                loadInitialData();
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .deleteBanner(id);
}

// ---- ADMIN CLAN ----
function loadAdminClan() {
    google.script.run
        .withSuccessHandler(registros => {
            const container = document.getElementById('adminClanList');
            if (!container) return;
            if (!registros || registros.length === 0) {
                container.innerHTML = '<p class="text-muted">No hay solicitudes de registro al clan.</p>';
                return;
            }
            container.innerHTML = `
        <table class="admin-table">
          <thead>
            <tr><th>Nombre</th><th>Nick</th><th>Game ID</th><th>Roles</th><th>Celular</th><th>Correo</th><th>Estado</th><th>Fecha</th><th>Acciones</th></tr>
          </thead>
          <tbody>
            ${registros.map(r => {
                const estado = (r.estado || 'pendiente').toLowerCase();
                let estadoBadge = '<span class="badge badge-gold">Pendiente</span>';
                if (estado === 'aceptado') estadoBadge = '<span class="badge" style="background:rgba(0,230,118,0.15);color:#00e676;border:1px solid rgba(0,230,118,0.4);">✅ Aceptado</span>';
                else if (estado === 'rechazado') estadoBadge = '<span class="badge" style="background:rgba(255,82,82,0.15);color:#ff5252;border:1px solid rgba(255,82,82,0.4);">❌ Rechazado</span>';

                const safeNick = escapeHtml(r.nick).replace(/'/g, "\\'");
                const safeEmail = escapeHtml(r.email || '').replace(/'/g, "\\'");
                const actionsHtml = !r.email
                    ? '<span class="text-muted" style="font-size:0.78rem;">Sin correo</span>'
                    : (estado === 'pendiente'
                        ? `<div style="display:flex;gap:6px;flex-wrap:wrap;">
                             <button type="button" class="btn btn-sm" style="padding:4px 8px;font-size:0.75rem;background:rgba(0,230,118,0.15);border:1px solid #00e676;color:#00e676;" onclick="responderClanSolicitud(${r.rowIndex}, '${safeNick}', '${safeEmail}', 'aceptado', this)">✅ Aceptar</button>
                             <button type="button" class="btn btn-sm" style="padding:4px 8px;font-size:0.75rem;background:rgba(255,82,82,0.15);border:1px solid #ff5252;color:#ff5252;" onclick="responderClanSolicitud(${r.rowIndex}, '${safeNick}', '${safeEmail}', 'rechazado', this)">❌ Rechazar</button>
                           </div>`
                        : `<span class="text-muted" style="font-size:0.78rem;">Respondido</span>`);

                return `
              <tr>
                <td style="color:var(--text-primary);font-weight:600;">${escapeHtml(r.nombre)}</td>
                <td><span class="badge badge-cyan">${escapeHtml(r.nick)}</span></td>
                <td>${escapeHtml(r.gameId)}</td>
                <td>${escapeHtml(r.rol)}</td>
                <td>${escapeHtml(r.celular || '-')}</td>
                <td>${escapeHtml(r.email || '-')}</td>
                <td>${estadoBadge}</td>
                <td class="text-muted">${r.fecha || '-'}</td>
                <td>${actionsHtml}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      `;
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .getClanRegistros();
}

function responderClanSolicitud(rowIndex, nick, email, decision, btnEl) {
    const actionLabel = decision === 'aceptado' ? 'ACEPTAR' : 'RECHAZAR';
    if (!confirm(`¿Seguro que deseas ${actionLabel} la solicitud de "${nick}" y enviar la notificación a ${email}?`)) {
        return;
    }
    if (btnEl) btnEl.disabled = true;
    showToast(`Enviando respuesta por correo a ${email}...`, 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (btnEl) btnEl.disabled = false;
            if (r && r.success) {
                showToast(`Solicitud ${decision === 'aceptado' ? 'aceptada' : 'rechazada'} y correo enviado a ${r.email} ✉️`, 'success');
                loadAdminClan();
            } else {
                showToast((r && r.message) || 'No se pudo procesar la respuesta', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btnEl) btnEl.disabled = false;
            showToast('Error: ' + e.message, 'error');
        })
        .responderSolicitudClan(rowIndex, nick, email, decision);
}

// ---- ADMIN CONFIG ----
function previewConfigImages() {
    const logoInp = document.getElementById('configLogoURL');
    const logoImg = document.getElementById('configLogoPreview');
    const logoStat = document.getElementById('configLogoStatus');
    if (logoInp && logoImg) {
        const u = _normalizeMediaImageUrl(logoInp.value);
        if (!u) {
            logoImg.style.display = 'none';
            if (logoStat) { logoStat.textContent = 'Sin URL configurada.'; logoStat.style.color = 'var(--text-muted)'; }
        } else {
            logoImg.onload = () => {
                logoImg.style.display = 'block';
                if (logoStat) { logoStat.textContent = '✅ Imagen válida'; logoStat.style.color = 'var(--green-neon)'; }
            };
            logoImg.onerror = () => {
                logoImg.style.display = 'none';
                if (logoStat) { logoStat.textContent = '⚠️ No se pudo cargar la URL del logo (usa enlace directo a imagen)'; logoStat.style.color = 'var(--red-neon)'; }
            };
            logoImg.src = u;
        }
    }

    const banInp = document.getElementById('configBannerURL');
    const banImg = document.getElementById('configBannerPreview');
    const banStat = document.getElementById('configBannerStatus');
    if (banInp && banImg) {
        const u = _normalizeMediaImageUrl(banInp.value);
        if (!u) {
            banImg.style.display = 'none';
            if (banStat) { banStat.textContent = 'Sin URL configurada.'; banStat.style.color = 'var(--text-muted)'; }
        } else {
            banImg.onload = () => {
                banImg.style.display = 'block';
                if (banStat) { banStat.textContent = '✅ Banner válido'; banStat.style.color = 'var(--green-neon)'; }
            };
            banImg.onerror = () => {
                banImg.style.display = 'none';
                if (banStat) { banStat.textContent = '⚠️ No se pudo cargar la URL del banner (usa enlace directo a imagen)'; banStat.style.color = 'var(--red-neon)'; }
            };
            banImg.src = u;
        }
    }
}

function loadAdminConfig() {
    google.script.run
        .withSuccessHandler(config => {
            if (!config) return;
            const fields = {
                'configSiteName': config.siteName || 'CoreInvaders',
                'configSiteSubtitle': config.siteSubtitle || '',
                'configHeroTagline': config.heroTagline || '',
                'configLogoURL': config.logoURL || '',
                'configBannerURL': config.bannerURL || '',
                'configAcercaDe': config.acercaDe || '',
                'configFooterText': config.footerText || ''
            };
            Object.entries(fields).forEach(([id, val]) => {
                const el = document.getElementById(id);
                if (el) el.value = val;
            });
            previewConfigImages();
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .getAllConfig();
}

function guardarConfig() {
    const siteName = document.getElementById('configSiteName').value.trim();
    const rawBanner = document.getElementById('configBannerURL').value.trim();
    const bannerURL = _normalizeMediaImageUrl(rawBanner);
    const acercaDe = document.getElementById('configAcercaDe').value.trim();

    const siteSubtitleEl = document.getElementById('configSiteSubtitle');
    const heroTaglineEl = document.getElementById('configHeroTagline');
    const logoURLEl = document.getElementById('configLogoURL');
    const footerTextEl = document.getElementById('configFooterText');

    const payload = {
        siteName: siteName,
        bannerURL: bannerURL,
        acercaDe: acercaDe
    };
    if (siteSubtitleEl) payload.siteSubtitle = siteSubtitleEl.value.trim();
    if (heroTaglineEl) payload.heroTagline = heroTaglineEl.value.trim();
    if (logoURLEl) {
        payload.logoURL = _normalizeMediaImageUrl(logoURLEl.value.trim());
        logoURLEl.value = payload.logoURL;
    }
    if (document.getElementById('configBannerURL')) {
        document.getElementById('configBannerURL').value = bannerURL;
    }
    if (footerTextEl) payload.footerText = footerTextEl.value.trim();

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                if (r.config) _applySiteConfig(r.config);
                else _applySiteConfig(payload);
                previewConfigImages();
                showToast('Configuración guardada y aplicada correctamente ✅', 'success');
            } else {
                showToast((r && r.message) || 'No se pudo guardar la configuración', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error al guardar configuración: ' + e.message, 'error'))
        .saveAllConfig(payload);
}

// ---- MODAL DE EDICIÓN GENÉRICO ----
function openEditModal() {
    const m = document.getElementById('editModal');
    if (m) m.classList.add('active');
}

function closeEditModal() {
    const m = document.getElementById('editModal');
    if (m) m.classList.remove('active');
}

// ---- ADMIN: GESTIÓN UNIFICADA DE USUARIOS Y ROLES ----
let _adminUsersCache = [];

function loadAdminModeradores() {
    google.script.run
        .withSuccessHandler(users => {
            _adminUsersCache = Array.isArray(users) ? users : [];
            renderAdminUsersTable(_adminUsersCache);
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .getUsuariosAdmin();
}

function filterAdminUsersList() {
    const qEl = document.getElementById('adminUserSearch');
    const q = qEl ? qEl.value.trim().toLowerCase() : '';
    if (!q) {
        renderAdminUsersTable(_adminUsersCache);
        return;
    }
    const filtered = _adminUsersCache.filter(u =>
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.nombre && u.nombre.toLowerCase().includes(q)) ||
        (u.nick && u.nick.toLowerCase().includes(q)) ||
        (u.gameId && u.gameId.toLowerCase().includes(q)) ||
        (u.rol && u.rol.toLowerCase().includes(q))
    );
    renderAdminUsersTable(filtered);
}

function renderAdminUsersTable(users) {
    const container = document.getElementById('adminModeradoresList');
    if (!container) return;
    if (!users || users.length === 0) {
        container.innerHTML = '<p class="text-muted">No hay usuarios registrados.</p>';
        return;
    }
    container.innerHTML = `
        <table class="admin-table">
          <thead>
            <tr>
              <th>Usuario / Correo</th>
              <th>Nombre / Nick</th>
              <th>Método</th>
              <th>Asignar Rol</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            ${users.map(u => {
        const isMainAdmin = u.email === 'admin';
        const rol = u.rol || 'usuario';
        const metodoLabel = u.metodoAuth === 'google' ? '🔵 Google' : '📧 Correo';
        return `
              <tr>
                <td>
                  <div style="font-weight:700;color:var(--text-primary);word-break:break-all;">${escapeHtml(u.email)}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(u.telefono || 'Sin WhatsApp')}</div>
                </td>
                <td>
                  <div style="font-weight:600;">${escapeHtml(u.nombre || '-')}</div>
                  <div style="font-size:0.78rem;color:var(--cyan-neon);">🎮 ${escapeHtml(u.nick || '-')}</div>
                  ${u.gameId ? `<div style="font-size:0.73rem;color:var(--gold);">🆔 ${escapeHtml(u.gameId)}</div>` : ''}
                </td>
                <td style="font-size:0.8rem;white-space:nowrap;">${metodoLabel}</td>
                <td>
                  ${isMainAdmin
                ? '<span class="badge-role badge-role-admin">👑 Admin Principal</span>'
                : `<select class="role-select" onchange="cambiarRolUsuarioAdmin('${escapeHtml(u.email)}', this.value)">
                         <option value="usuario" ${rol === 'usuario' ? 'selected' : ''}>👤 Usuario</option>
                         <option value="moderador" ${rol === 'moderador' ? 'selected' : ''}>🛡️ Moderador</option>
                         <option value="admin" ${rol === 'admin' ? 'selected' : ''}>👑 Admin</option>
                       </select>`}
                </td>
                <td>
                  ${isMainAdmin
                ? '<span class="text-muted" style="font-size:0.8rem;">Protegido</span>'
                : `<button type="button" class="btn btn-sm btn-danger" onclick="eliminarUsuarioAdmin('${escapeHtml(u.email)}')">🗑️</button>`}
                </td>
              </tr>`;
    }).join('')}
          </tbody>
        </table>`;
}

function cambiarRolUsuarioAdmin(email, nuevoRol) {
    showToast(`Actualizando rol de ${email}...`, 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(`Rol actualizado a "${nuevoRol}" para ${email}`, 'success');
                _adminUsersCache.forEach(u => {
                    if (u.email === email) u.rol = nuevoRol;
                });
                if (currentUser && currentUser.email === email) {
                    currentUser.rol = nuevoRol;
                    saveUserSession(currentUser);
                }
            } else {
                showToast((r && r.message) || 'No se pudo cambiar el rol', 'error');
                loadAdminModeradores();
            }
        })
        .withFailureHandler(e => {
            showToast('Error: ' + e.message, 'error');
            loadAdminModeradores();
        })
        .cambiarRolUsuario(email, nuevoRol);
}

function crearUsuarioModerador() {
    const email = document.getElementById('modEmail').value.trim();
    const nombre = document.getElementById('modNombre').value.trim();
    const nickEl = document.getElementById('modNick');
    const gidEl = document.getElementById('modGameId');
    const telEl = document.getElementById('modTelefono');
    const nick = nickEl ? nickEl.value.trim() : nombre;
    const gameId = gidEl ? gidEl.value.trim() : '';
    const telefono = telEl ? telEl.value.trim() : '';
    const password = document.getElementById('modPassword').value.trim();
    const rol = document.getElementById('modRol').value;

    if (!email || !nombre || !password) {
        showToast('Completa usuario/correo, nombre y contraseña', 'error');
        return;
    }

    showToast('Creando usuario...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(`¡Usuario "${nombre}" creado como ${rol}!`, 'success');
                document.getElementById('modEmail').value = '';
                document.getElementById('modNombre').value = '';
                if (nickEl) nickEl.value = '';
                if (gidEl) gidEl.value = '';
                if (telEl) telEl.value = '';
                document.getElementById('modPassword').value = '';
                loadAdminModeradores();
            } else {
                showToast((r && r.message) || 'Error al crear usuario', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .crearUsuarioModerador(email, nombre, password, rol, nick, telefono, gameId);
}

function eliminarUsuarioAdmin(email) {
    if (!confirm(`¿Eliminar el usuario "${email}"?`)) return;
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('Usuario eliminado', 'success');
                loadAdminModeradores();
            } else {
                showToast((r && r.message) || 'Error al eliminar', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .eliminarUsuarioAdmin(email);
}

// ---- ADMIN: ENVÍO DE NOTIFICACIONES DESDE LA APP ----
let _notifPickerUsers = [];

function loadAdminNotificaciones() {
    google.script.run
        .withSuccessHandler(users => {
            _notifPickerUsers = Array.isArray(users)
                ? users.filter(u => u.email && u.email.indexOf('@') !== -1)
                : [];
            renderNotifUsersChecklist(_notifPickerUsers);
        })
        .withFailureHandler(e => console.warn('Notif picker load err:', e))
        .getUsuariosAdmin();
}

function toggleNotifAdminTargetPicker() {
    const scope = document.getElementById('notifAdminScope');
    const wrap = document.getElementById('notifSpecificPickerWrap');
    if (scope && wrap) {
        wrap.style.display = scope.value === 'SPECIFIC' ? 'block' : 'none';
    }
}

function renderNotifUsersChecklist(users) {
    const box = document.getElementById('notifUsersChecklist');
    if (!box) return;
    if (!users || users.length === 0) {
        box.innerHTML = '<p class="text-muted" style="font-size:0.82rem;">No hay usuarios con correo registrado.</p>';
        return;
    }
    box.innerHTML = users.map(u => `
        <label class="notif-user-check-item" data-search="${escapeHtml((u.email + ' ' + u.nombre + ' ' + u.nick).toLowerCase())}">
            <input type="checkbox" class="notif-target-checkbox" value="${escapeHtml(u.email)}" style="width:16px;height:16px;accent-color:var(--cyan-neon);">
            <div style="flex:1;min-width:0;">
                <div style="font-weight:700;color:var(--text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${escapeHtml(u.nick || u.nombre || u.email)}
                </div>
                <div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(u.email)}</div>
            </div>
        </label>
    `).join('');
}

function filterNotifUserPicker() {
    const q = (document.getElementById('notifUserFilter')?.value || '').trim().toLowerCase();
    document.querySelectorAll('#notifUsersChecklist .notif-user-check-item').forEach(el => {
        const hay = el.getAttribute('data-search') || '';
        el.style.display = (!q || hay.includes(q)) ? 'flex' : 'none';
    });
}

function enviarNotificacionAdminSubmit() {
    const scope = document.getElementById('notifAdminScope')?.value || 'ALL';
    const titulo = document.getElementById('notifAdminTitulo')?.value.trim() || '';
    const mensaje = document.getElementById('notifAdminMensaje')?.value.trim() || '';
    const imagenURL = document.getElementById('notifAdminImagen')?.value.trim() || '';
    const tambienCorreo = Boolean(document.getElementById('notifAdminAlsoEmail')?.checked);
    const btn = document.getElementById('btnEnviarNotifAdmin');

    if (!titulo || !mensaje) {
        showToast('Completa el título y mensaje de la notificación', 'error');
        return;
    }

    let selectedEmails = [];
    if (scope === 'SPECIFIC') {
        selectedEmails = Array.from(document.querySelectorAll('.notif-target-checkbox:checked')).map(cb => cb.value);
        if (selectedEmails.length === 0) {
            showToast('Selecciona al menos un usuario destinatario', 'error');
            return;
        }
    }

    const adminName = (adminInfo && adminInfo.nombre) ? adminInfo.nombre : 'Administración CoreInvaders';
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Enviando notificación...'; }
    showToast('Enviando notificación a la app...', 'info');

    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '🔔 ENVIAR NOTIFICACIÓN APP'; }
            if (r && r.success) {
                const msgExtra = r.emailsEnviados > 0 ? ` y ${r.emailsEnviados} correo(s)` : '';
                showToast(`¡Notificación enviada${msgExtra}!`, 'success');
                document.getElementById('notifAdminTitulo').value = '';
                document.getElementById('notifAdminMensaje').value = '';
                document.getElementById('notifAdminImagen').value = '';
                document.querySelectorAll('.notif-target-checkbox:checked').forEach(cb => { cb.checked = false; });
            } else {
                showToast((r && r.message) || 'No se pudo enviar la notificación', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '🔔 ENVIAR NOTIFICACIÓN APP'; }
            showToast('Error: ' + e.message, 'error');
        })
        .enviarNotificacionAdminApp(titulo, mensaje, imagenURL, scope, selectedEmails, tambienCorreo, adminName);
}

// ---- UTILIDAD ESCAPE HTML ----
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// ---- TORNEO DETALLE (PARTICIPANTES + BRACKET) ----
window.currentTorneoFixture = [];
window.currentTorneoData = null;

function openTorneoDetalle(torneoId) {
    if (!isUserAuthorized()) {
        showToast('Inicia sesión para hacer seguimiento a los torneos y brackets', 'info');
        openUserAuthModal(() => openTorneoDetalle(torneoId));
        return;
    }
    previousSection = currentSection;
    showSection('torneo-detalle');

    if (torneoAutoRefreshInterval) {
        clearInterval(torneoAutoRefreshInterval);
        torneoAutoRefreshInterval = null;
    }

    const titleEl = document.getElementById('detalleTorneoTitulo');
    const infoEl = document.getElementById('detalleTorneoInfo');
    const partEl = document.getElementById('detalleTorneoParticipantes');
    const bracketEl = document.getElementById('detalleTorneoBracket');

    if (titleEl) titleEl.textContent = '⏳ Cargando...';
    if (infoEl) infoEl.innerHTML = '';
    if (partEl) partEl.innerHTML = '';
    if (bracketEl) bracketEl.innerHTML = '';

    _fetchAndRenderTorneoDetalle(torneoId);

    // Auto-refresh en tiempo real cada 15 segundos
    torneoAutoRefreshInterval = setInterval(() => {
        if (currentSection === 'torneo-detalle') {
            _silentRefreshBracket(torneoId);
        }
    }, 15000);
}

function _fetchAndRenderTorneoDetalle(torneoId) {
    google.script.run
        .withSuccessHandler(torneo => {
            if (!torneo) {
                const titleEl = document.getElementById('detalleTorneoTitulo');
                if (titleEl) titleEl.textContent = '❌ Torneo no encontrado';
                return;
            }

            window.currentTorneoData = torneo;
            const titleEl = document.getElementById('detalleTorneoTitulo');
            const infoEl = document.getElementById('detalleTorneoInfo');
            if (titleEl) titleEl.textContent = '🏆 ' + torneo.nombre;

            const tipoLabel = torneo.tipo === '1v1' ? '⚔️ 1 vs 1 (Individual)' :
                torneo.tipo === '3v3' ? '👥 3 vs 3 (Equipos)' : '🏟️ 5 vs 5 (Equipos)';
            const statusClass = torneo.estado === 'activo' ? 'status-activo' :
                torneo.estado === 'en curso' ? 'status-encurso' :
                    torneo.estado === 'finalizado' ? 'status-finalizado' :
                        torneo.estado === 'proximamente' ? 'status-proximamente' : 'status-cerrado';
            const statusLabel = torneo.estado === 'activo' ? '✅ Inscripciones Abiertas' :
                torneo.estado === 'en curso' ? '⚔️ En Curso' :
                    torneo.estado === 'finalizado' ? '🏆 Finalizado' :
                        torneo.estado === 'proximamente' ? '🕐 Próximamente' : '❌ Cerrado';

            if (infoEl) {
                infoEl.innerHTML = `
                        <div class="card mb-20" style="border-left:4px solid var(--gold);padding:20px;">
                            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                                <span class="tournament-type">${tipoLabel}</span>
                                <span class="tournament-status ${statusClass}">${statusLabel}</span>
                            </div>
                            <div class="tournament-info mt-20" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                                <div>
                                    📅 Creado: ${torneo.fechaCreacion || '-'}
                                    ${torneo.fechaApertura ? ' &nbsp;|&nbsp; 🗓️ Apertura: ' + torneo.fechaApertura + (torneo.horaApertura ? ' ' + torneo.horaApertura : '') : ''}
                                </div>
                                <span class="text-cyan" style="font-size:0.8rem;">⚡ Actualización en tiempo real activa (15s)</span>
                            </div>
                            ${torneo.tipo === '1v1' ? `
                                <div style="margin-top:14px;padding:12px 16px;background:rgba(0,229,255,0.06);border:1px solid rgba(0,229,255,0.25);border-radius:6px;font-size:0.85rem;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                                    <span style="color:var(--cyan-neon);font-weight:700;">⚔️ MODALIDAD 1 VS 1:</span>
                                    <span style="color:#c9d1d9;">En este torneo cada enfrentamiento del bracket puede tener una clase obligatoria (🔮 Mago, 🗡️ Asesino, ⚔️ Combatiente, 🏹 Tirador, 🛡️ Tanque) o ser Libre. Consulta tu tarjeta de partida en el fixture a continuación.</span>
                                </div>
                            ` : ''}
                        </div>
                    `;
            }

            _loadDetalleParticipantes(torneoId, torneo);
            _loadDetalleBracket(torneoId, torneo);
        })
        .withFailureHandler(e => {
            const titleEl = document.getElementById('detalleTorneoTitulo');
            if (titleEl) titleEl.textContent = '❌ Error al cargar torneo';
        })
        .getTorneoById(torneoId);
}

function _silentRefreshBracket(torneoId) {
    window._silentNextApiCall = true;
    google.script.run
        .withSuccessHandler(fixture => {
            if (!fixture) return;
            window.currentTorneoFixture = fixture;
            if (window.currentTorneoData) {
                _renderBracketContent(torneoId, window.currentTorneoData, fixture);
            }
        })
        .getFixture(torneoId);
}

function volverDeDetalleTorneo() {
    if (torneoAutoRefreshInterval) {
        clearInterval(torneoAutoRefreshInterval);
        torneoAutoRefreshInterval = null;
    }
    showSection(previousSection || 'historial');
}

function _loadDetalleParticipantes(torneoId, torneo) {
    google.script.run
        .withSuccessHandler(registros => {
            const partEl = document.getElementById('detalleTorneoParticipantes');
            if (!partEl) return;

            const hasRegistros = Array.isArray(registros) && registros.length > 0;
            const startCollapsed = hasRegistros && (registros.length > 3 || torneo.estado === 'en curso' || torneo.estado === 'finalizado');

            let html = `<div class="card mb-20" style="border-left:4px solid var(--cyan-neon);padding:20px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;${hasRegistros ? 'cursor:pointer;' : 'margin-bottom:15px;'}" ${hasRegistros ? `onclick="toggleDetalleParticipantes(${registros.length})"` : ''}>
                        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                            <h3 style="color:var(--cyan-neon);font-family:'Orbitron';font-size:1rem;margin:0;">
                                📋 PARTICIPANTES REGISTRADOS (${registros ? registros.length : 0}/8)
                            </h3>
                            ${registros && registros.length === 8 ? '<span class="badge badge-gold">CUPO COMPLETO (8/8)</span>' : ''}
                        </div>
                        ${hasRegistros ? `
                            <button type="button" class="btn btn-sm btn-outline" id="btnToggleParticipantes" onclick="event.stopPropagation();toggleDetalleParticipantes(${registros.length})">
                                ${startCollapsed ? `🔽 Expandir (${registros.length})` : '🔼 Contraer'}
                            </button>
                        ` : ''}
                    </div>`;

            if (!hasRegistros) {
                html += '<p class="text-muted">Aún no hay participantes inscritos.</p>';
            } else {
                html += `<div id="detalleParticipantesHint" class="text-muted" style="font-size:0.82rem;margin-top:8px;display:${startCollapsed ? 'block' : 'none'};">
                            👥 Lista contraída (${registros.length} ${registros.length === 1 ? 'inscrito' : 'inscritos'}). Haz clic en <strong>Expandir</strong> para ver todos los participantes.
                         </div>`;
                html += `<div id="detalleParticipantesBody" style="display:${startCollapsed ? 'none' : 'block'};margin-top:15px;">`;
                html += '<div class="participants-grid">';
                registros.forEach((r, i) => {
                    const miembros = (r.miembros || []).map(m =>
                        `<span class="badge badge-cyan" style="margin:3px 2px;">👤 ${escapeHtml(m.nick || m.nombre || '')} (ID: ${escapeHtml(m.gameId || '')})</span>`
                    ).join(' ');

                    const suplentesHtml = (Array.isArray(r.suplentes) && r.suplentes.length > 0)
                        ? '<div style="margin-top:4px;">' + r.suplentes.map(s =>
                            `<span class="badge badge-gold" style="margin:3px 2px;font-size:0.75rem;">🛡️ Suplente: ${escapeHtml(s.nick || s.nombre || '')} (ID: ${escapeHtml(s.gameId || '')})</span>`
                        ).join(' ') + '</div>'
                        : '';

                    const telClean = (r.telefono || '').replace(/\D/g, '');
                    const telBadge = r.telefono ? `
                            <a href="https://wa.me/${telClean}?text=${encodeURIComponent('Hola! Te contacto desde CoreInvaders por el torneo ' + torneo.nombre)}" target="_blank" class="badge badge-gold" style="text-decoration:none;display:inline-flex;align-items:center;gap:4px;font-size:0.75rem;">
                                💬 WhatsApp: ${escapeHtml(r.telefono)}
                            </a>
                        ` : '';

                    html += `
                        <div class="participant-item">
                            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                <span class="participant-number">#${i + 1}</span>
                                <strong class="text-cyan">${r.nombreEquipo ? escapeHtml(r.nombreEquipo) : 'Participante Individual'}</strong>
                                ${telBadge}
                            </div>
                            <div style="margin-top:6px;">${miembros}</div>
                            ${suplentesHtml}
                        </div>`;
                });
                html += '</div></div>';
            }

            // Admin / Moderador: botones de comunicado y sorteo
            if (isAdmin) {
                const showComunicado = ((torneo.estado === 'activo' || torneo.estado === 'en curso') && registros.length >= 1);
                const showSorteo = ((torneo.estado === 'cerrado' || torneo.estado === 'activo') && registros.length >= 2);
                if (showComunicado || showSorteo) {
                    html += `<div style="margin-top:20px;display:flex;justify-content:center;gap:12px;flex-wrap:wrap;">`;
                    if (showComunicado) {
                        html += `
                            <button type="button" class="btn btn-cyan" onclick="abrirComunicadoTorneo('${torneoId}','${escapeHtml(torneo.nombre).replace(/'/g, "\\'")}','${torneo.tipo}')">
                                📢 ENVIAR COMUNICADO POR CORREO (${registros.length})
                            </button>`;
                    }
                    if (showSorteo) {
                        html += `
                            <button type="button" class="btn btn-gold" onclick="realizarSorteo('${torneoId}')">
                                🎲 CERRAR INSCRIPCIONES Y REALIZAR SORTEO DE ENCUENTROS
                            </button>`;
                    }
                    html += `</div>`;
                }
            }

            html += '</div>';
            partEl.innerHTML = html;
        })
        .withFailureHandler(e => showToast('Error al cargar participantes', 'error'))
        .getRegistrosTorneo(torneoId);
}

function toggleDetalleParticipantes(totalCount) {
    const body = document.getElementById('detalleParticipantesBody');
    const btn = document.getElementById('btnToggleParticipantes');
    const hint = document.getElementById('detalleParticipantesHint');
    if (!body || !btn) return;
    const isHidden = body.style.display === 'none';
    body.style.display = isHidden ? 'block' : 'none';
    if (hint) hint.style.display = isHidden ? 'none' : 'block';
    btn.innerHTML = isHidden ? '🔼 Contraer' : `🔽 Expandir (${totalCount})`;
}

function _loadDetalleBracket(torneoId, torneo) {
    google.script.run
        .withSuccessHandler(fixture => {
            window.currentTorneoFixture = fixture || [];
            _renderBracketContent(torneoId, torneo, fixture || []);
        })
        .withFailureHandler(e => showToast('Error al cargar bracket', 'error'))
        .getFixture(torneoId);
}

function _renderBracketContent(torneoId, torneo, fixture) {
    const bracketEl = document.getElementById('detalleTorneoBracket');
    if (!bracketEl) return;

    if (!fixture || fixture.length === 0) {
        if (torneo.estado === 'en curso' || torneo.estado === 'finalizado') {
            bracketEl.innerHTML = '<p class="text-muted text-center mt-20">No se han generado enfrentamientos aún.</p>';
        } else {
            bracketEl.innerHTML = '';
        }
        return;
    }

    // Group matches by round preserving order
    const roundOrder = [];
    const rounds = {};
    fixture.forEach(m => {
        if (!rounds[m.ronda]) {
            rounds[m.ronda] = [];
            roundOrder.push(m.ronda);
        }
        rounds[m.ronda].push(m);
    });

    let html = `<div class="card mb-20" style="border-left:4px solid var(--gold);padding:20px;overflow-x:auto;">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:15px;">
                <h3 style="color:var(--gold);font-family:'Orbitron';font-size:1rem;margin:0;">
                    🏆 FIXTURE RAMIFICADO — ENFRENTAMIENTOS
                </h3>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                    ${isAdmin ? `
                        <button type="button" class="btn btn-sm btn-outline" style="font-size:0.75rem;padding:4px 10px;border-color:var(--gold);color:var(--gold);" onclick="activarRecordatoriosTrigger()">
                            ⏰ Activar Alertas Automáticas (15m, 10m, 5m)
                        </button>
                    ` : ''}
                    <span class="text-muted" style="font-size:0.8rem;">💡 Haz clic en cualquier partida para ver la sala, Game IDs y contacto</span>
                </div>
            </div>
            ${torneo.tipo === '1v1' ? `
                <div style="margin-bottom:18px;padding:12px 16px;background:rgba(255,184,0,0.06);border:1px solid rgba(255,184,0,0.3);border-radius:8px;font-size:0.85rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
                    <div>
                        <strong style="color:var(--gold);">🛡️ CLASES ASIGNADAS (1 VS 1):</strong>
                        <span style="color:#c9d1d9;margin-left:6px;">Cada recuadro indica la clase que te tocó combatir. Haz clic en la partida para ingresar a la sala:</span>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:0.72rem;font-weight:700;">
                        <span style="padding:2px 8px;border-radius:4px;background:rgba(0,229,255,0.15);border:1px solid rgba(0,229,255,0.4);color:var(--cyan-neon);">⚔️ Libre</span>
                        <span style="padding:2px 8px;border-radius:4px;background:rgba(186,104,200,0.2);border:1px solid rgba(186,104,200,0.4);color:#ce93d8;">🔮 Mago</span>
                        <span style="padding:2px 8px;border-radius:4px;background:rgba(239,83,80,0.2);border:1px solid rgba(239,83,80,0.4);color:#ef5350;">🗡️ Asesino</span>
                        <span style="padding:2px 8px;border-radius:4px;background:rgba(255,167,38,0.2);border:1px solid rgba(255,167,38,0.4);color:#ffa726;">⚔️ Combatiente</span>
                        <span style="padding:2px 8px;border-radius:4px;background:rgba(102,187,106,0.2);border:1px solid rgba(102,187,106,0.4);color:#66bb6a;">🏹 Tirador</span>
                        <span style="padding:2px 8px;border-radius:4px;background:rgba(66,165,245,0.2);border:1px solid rgba(66,165,245,0.4);color:#42a5f5;">🛡️ Tanque</span>
                    </div>
                </div>
            ` : ''}
            <div class="bracket-tree-container">`;

    roundOrder.forEach((roundName, rIdx) => {
        const matches = rounds[roundName];
        const isLastRound = (rIdx === roundOrder.length - 1);

        html += `<div class="bracket-round-col" data-round="${escapeHtml(roundName)}">
                <div class="bracket-round-title">
                    ${escapeHtml(roundName)}
                </div>
                <div class="bracket-matches-col">`;

        // Group into pairs of 2 for tree lines
        for (let p = 0; p < matches.length; p += 2) {
            const m1 = matches[p];
            const m2 = matches[p + 1];

            html += `<div class="bracket-pair ${isLastRound ? 'is-final' : ''}">`;
            html += _renderMatchCard(torneoId, m1, torneo);
            if (m2) {
                html += _renderMatchCard(torneoId, m2, torneo);
            }
            html += `</div>`; // bracket-pair
        }

        html += `</div></div>`; // bracket-matches-col, bracket-round-col
    });

    html += `</div>`; // bracket-tree-container

    // Admin: reset button
    if (isAdmin && (torneo.estado === 'en curso')) {
        html += `
            <div style="margin-top:15px;text-align:right;">
                <button type="button" class="btn btn-sm btn-danger" onclick="eliminarFixtureAdmin('${torneoId}')">
                    🗑️ Eliminar Fixture y Reiniciar Sorteo
                </button>
            </div>`;
    }

    // Champion banner if final has winner
    const finalMatch = fixture[fixture.length - 1];
    if (finalMatch && finalMatch.ganador && finalMatch.ganador !== 'Por definir' && finalMatch.ganador !== '') {
        html += `
            <div class="champion-banner">
                <div class="champion-icon">🏆</div>
                <div class="champion-text">¡CAMPEÓN DEL TORNEO!</div>
                <div class="champion-name">${escapeHtml(finalMatch.ganador)}</div>
            </div>`;
    }

    html += `</div>`; // card
    bracketEl.innerHTML = html;
}

function _renderMatchCard(torneoId, match, torneo) {
    const e1Winner = (match.ganador === match.equipo1 && match.ganador !== '');
    const e2Winner = (match.ganador === match.equipo2 && match.ganador !== '');
    const e1Loser = (match.perdedor === match.equipo1 && match.perdedor !== '');
    const e2Loser = (match.perdedor === match.equipo2 && match.perdedor !== '');

    const e1Class = e1Winner ? 'bracket-winner' : (e1Loser ? 'bracket-loser' : '');
    const e2Class = e2Winner ? 'bracket-winner' : (e2Loser ? 'bracket-loser' : '');

    const boBadge = `<span class="badge badge-cyan" style="font-size:0.7rem;padding:2px 6px;">${escapeHtml(match.boFormat || 'Bo1')}</span>`;
    const evidenceBadge = match.evidenciaURL ? `
            <a href="${escapeHtml(match.evidenciaURL)}" target="_blank" class="badge badge-gold" style="text-decoration:none;font-size:0.68rem;padding:2px 5px;" onclick="event.stopPropagation()">
                📸 Captura
            </a>
        ` : '';
    const horaBadge = match.horaPartido ? `<div class="bracket-hora-badge">🕒 ${escapeHtml(match.horaPartido)}</div>` : '';

    const is1v1 = (torneo && torneo.tipo === '1v1');
    const claseVal = match.modalidadClase || (is1v1 ? 'Libre' : '');
    const cleanClase = claseVal.toLowerCase();

    let claseStyle = 'background:rgba(0,229,255,0.12);border:1px solid rgba(0,229,255,0.4);color:var(--cyan-neon);';
    let claseIcon = '⚔️';
    if (cleanClase === 'mago') {
        claseStyle = 'background:rgba(186,104,200,0.2);border:1px solid rgba(186,104,200,0.5);color:#ce93d8;';
        claseIcon = '🔮';
    } else if (cleanClase === 'asesino') {
        claseStyle = 'background:rgba(239,83,80,0.2);border:1px solid rgba(239,83,80,0.5);color:#ef5350;';
        claseIcon = '🗡️';
    } else if (cleanClase === 'combatiente') {
        claseStyle = 'background:rgba(255,167,38,0.2);border:1px solid rgba(255,167,38,0.5);color:#ffa726;';
        claseIcon = '⚔️';
    } else if (cleanClase === 'tirador') {
        claseStyle = 'background:rgba(102,187,106,0.2);border:1px solid rgba(102,187,106,0.5);color:#66bb6a;';
        claseIcon = '🏹';
    } else if (cleanClase === 'tanque') {
        claseStyle = 'background:rgba(66,165,245,0.2);border:1px solid rgba(66,165,245,0.5);color:#42a5f5;';
        claseIcon = '🛡️';
    }

    const claseBadge = (is1v1 && claseVal) ? `
        <div class="bracket-clase-badge" style="font-size:0.68rem;padding:3px 6px;border-radius:4px;${claseStyle}margin-bottom:5px;text-align:center;font-weight:800;letter-spacing:0.5px;">
            ${claseIcon} CLASE: ${escapeHtml(claseVal.toUpperCase())}
        </div>
    ` : '';

    return `
        <div class="bracket-match-node" onclick="openMatchModal('${torneoId}', '${escapeHtml(match.ronda)}', ${match.partido})">
            <div class="bracket-match-topbar">
                <div style="display:flex;align-items:center;gap:4px;">
                    ${boBadge}
                    <span style="font-size:0.7rem;color:var(--text-muted);font-weight:700;">#${match.partido}</span>
                </div>
                ${evidenceBadge}
            </div>
            ${claseBadge}
            ${horaBadge}
            <div class="bracket-team-row ${e1Class}">
                <span class="team-label">${match.equipo1 === 'BYE' ? '<span class="text-muted">BYE</span>' : escapeHtml(match.equipo1)}</span>
                ${e1Winner ? '🏆' : ''}
            </div>

            <div class="bracket-mid-vs">
                <span class="vs-pill">${match.marcador ? escapeHtml(match.marcador) : 'VS'}</span>
            </div>

            <div class="bracket-team-row ${e2Class}">
                <span class="team-label">${match.equipo2 === 'BYE' ? '<span class="text-muted">BYE</span>' : escapeHtml(match.equipo2)}</span>
                ${e2Winner ? '🏆' : ''}
            </div>

            <div class="bracket-node-cta">
                <span>🎮 Sala de Partida</span>
            </div>
        </div>`;
}

// ---- MATCH / SALA DE PARTIDA MODAL ----
function openMatchModal(torneoId, ronda, partido) {
    const fixture = window.currentTorneoFixture || [];
    const match = fixture.find(m => m.ronda === ronda && Number(m.partido) === Number(partido));
    if (!match) {
        showToast('Información de partida no disponible', 'error');
        return;
    }

    const modal = document.getElementById('matchModal');
    const content = document.getElementById('matchModalContent');
    if (!modal || !content) return;

    const torneo = window.currentTorneoData || {};
    const isReady = (match.equipo1 !== 'Por definir' && match.equipo2 !== 'Por definir' && match.equipo1 !== 'BYE' && match.equipo2 !== 'BYE');

    // Equipo 1 Render
    const eq1Info = match.equipo1Info;
    const eq1MembersHtml = _renderTeamRosterForModal(eq1Info, match.equipo1);
    const eq1Tel = eq1Info && eq1Info.telefono ? eq1Info.telefono : '';
    const eq1TelClean = eq1Tel.replace(/\D/g, '');

    // Equipo 2 Render
    const eq2Info = match.equipo2Info;
    const eq2MembersHtml = _renderTeamRosterForModal(eq2Info, match.equipo2);
    const eq2Tel = eq2Info && eq2Info.telefono ? eq2Info.telefono : '';
    const eq2TelClean = eq2Tel.replace(/\D/g, '');

    const statusLabel = match.ganador ? '🏁 PARTIDA FINALIZADA' : (isReady ? '⚔️ SALA LISTA / EN JUEGO' : '⏳ ESPERANDO RIVAL');
    const statusColor = match.ganador ? 'var(--gold)' : (isReady ? 'var(--green-neon)' : 'var(--text-muted)');

    let html = `
            <div style="text-align:center;margin-bottom:20px;">
                <span class="badge badge-cyan" style="font-size:0.8rem;padding:4px 10px;margin-bottom:8px;">${escapeHtml(match.ronda)} • Partido #${match.partido}</span>
                <span class="badge badge-gold" style="font-size:0.8rem;padding:4px 10px;margin-bottom:8px;margin-left:4px;">${escapeHtml(match.boFormat || 'Bo1')}</span>
                <h2 style="font-family:'Orbitron';color:#fff;font-size:1.3rem;margin-top:6px;">🎮 SALA DE ENFRENTAMIENTO</h2>
                <div style="color:${statusColor};font-weight:700;font-size:0.85rem;letter-spacing:1px;margin-top:4px;">${statusLabel}</div>
            </div>

            <div class="match-room-teams-grid">
                <!-- EQUIPO 1 -->
                <div class="match-room-team-card ${match.ganador === match.equipo1 && match.ganador ? 'is-winner' : ''}">
                    <div class="match-room-team-header">
                        <strong class="text-cyan" style="font-size:1.15rem;">${escapeHtml(match.equipo1)}</strong>
                        ${match.ganador === match.equipo1 && match.ganador ? '<span class="badge badge-gold">🏆 GANADOR</span>' : ''}
                    </div>
                    ${eq1Tel ? `
                        <a href="https://wa.me/${eq1TelClean}?text=${encodeURIComponent('Hola capitán de ' + match.equipo1 + '! Te escribo de CoreInvaders para coordinar la sala en Mobile Legends del torneo: ' + match.ronda + ' Partido #' + match.partido)}" target="_blank" class="btn btn-sm btn-gold mt-20" style="width:100%;text-decoration:none;gap:6px;">
                            💬 WhatsApp Capitán (${escapeHtml(eq1Tel)})
                        </a>
                    ` : ''}
                    <div style="margin-top:14px;">
                        <span style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;font-weight:700;">Integrantes & Game IDs:</span>
                        ${eq1MembersHtml}
                    </div>
                </div>

                <!-- VS / MARCADOR -->
                <div class="match-room-vs-box">
                    <span style="font-family:'Orbitron';font-size:1.4rem;color:var(--gold);font-weight:800;">
                        ${match.marcador ? escapeHtml(match.marcador) : 'VS'}
                    </span>
                    <span style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(match.boFormat || 'Bo1')}</span>
                </div>

                <!-- EQUIPO 2 -->
                <div class="match-room-team-card ${match.ganador === match.equipo2 && match.ganador ? 'is-winner' : ''}">
                    <div class="match-room-team-header">
                        <strong class="text-cyan" style="font-size:1.15rem;">${escapeHtml(match.equipo2)}</strong>
                        ${match.ganador === match.equipo2 && match.ganador ? '<span class="badge badge-gold">🏆 GANADOR</span>' : ''}
                    </div>
                    ${eq2Tel ? `
                        <a href="https://wa.me/${eq2TelClean}?text=${encodeURIComponent('Hola capitán de ' + match.equipo2 + '! Te escribo de CoreInvaders para coordinar la sala en Mobile Legends del torneo: ' + match.ronda + ' Partido #' + match.partido)}" target="_blank" class="btn btn-sm btn-gold mt-20" style="width:100%;text-decoration:none;gap:6px;">
                            💬 WhatsApp Capitán (${escapeHtml(eq2Tel)})
                        </a>
                    ` : ''}
                    <div style="margin-top:14px;">
                        <span style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;font-weight:700;">Integrantes & Game IDs:</span>
                        ${eq2MembersHtml}
                    </div>
                </div>
            </div>`;

    // Evidencia si ya existe
    if (match.evidenciaURL) {
        html += `
            <div class="card mt-20" style="text-align:center;padding:15px;border-left:3px solid var(--green-neon);">
                <span class="text-cyan" style="font-weight:700;">📸 Captura / Comprobante de Victoria Registrado:</span>
                <div style="margin-top:8px;">
                    <a href="${escapeHtml(match.evidenciaURL)}" target="_blank" class="btn btn-sm btn-outline">
                        🖼️ Abrir Captura de Pantalla
                    </a>
                </div>
            </div>`;
    }

    // PANEL DE ADMINISTRADOR / MODERADOR: ASIGNAR HORA
    if (isAdmin && isReady) {
        const horaActual = match.horaPartido || '';
        html += `
            <div class="hora-assignment-panel">
                <label>🕒 ASIGNAR / EDITAR HORA DEL PARTIDO</label>
                <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
                    <input type="datetime-local" class="form-control" id="modalHoraInput" value="${escapeHtml(horaActual)}" style="flex:1;min-width:200px;">
                    <button type="button" class="btn btn-sm btn-gold" onclick="submitAsignarHora('${torneoId}', '${escapeHtml(match.ronda)}', ${match.partido})">
                        📨 Asignar y Notificar
                    </button>
                </div>
                ${horaActual ? `<div style="margin-top:6px;font-size:0.8rem;color:var(--gold);">⏰ Hora actual: <strong>${escapeHtml(horaActual)}</strong></div>` : ''}
            </div>`;
    }

    // PANEL MODALIDAD / CLASE PARA 1 VS 1
    const is1v1Match = (torneo.tipo === '1v1');
    if (is1v1Match) {
        const claseActual = match.modalidadClase || 'Libre';
        const isClaseLibre = (claseActual.toLowerCase() === 'libre' || claseActual.toLowerCase() === 'normal');

        if (isAdmin && isReady) {
            html += `
                <div class="card mt-20" style="border:1px solid var(--cyan-neon);padding:18px;background:rgba(0,229,255,0.04);">
                    <h4 style="color:var(--cyan-neon);font-family:'Orbitron';font-size:0.92rem;margin-bottom:8px;">
                        ⚔️ MODALIDAD DE COMBATE 1 VS 1 (CLASE DE HÉROE)
                    </h4>
                    <p style="font-size:0.8rem;color:var(--text-muted);margin-bottom:12px;">
                        Configura si los combatientes eligen cualquier héroe o una clase obligatoria (Mago, Asesino, Combatiente, Tirador o Tanque). Al guardar se notificará por correo.
                    </p>
                    <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
                        <button type="button" class="btn btn-sm btn-outline" onclick="document.getElementById('modalClase1v1Select').value='Libre';showToast('Modalidad Normal / Libre seleccionada','info');">
                            ⚔️ Normal / Libre
                        </button>
                        <button type="button" class="btn btn-sm btn-gold" onclick="sortearClase1v1()">
                            🎲 Sortear Clase al Azar
                        </button>
                    </div>
                    <div class="form-group">
                        <label style="font-size:0.85rem;">Clase Seleccionada para este Encuentro:</label>
                        <select class="form-control" id="modalClase1v1Select" style="color:#fff;background:rgba(10,12,18,0.8);border:1px solid var(--cyan-neon);">
                            <option value="Libre" ${claseActual === 'Libre' ? 'selected' : ''}>⚔️ Normal / Libre (Cualquier Héroe)</option>
                            <option value="Mago" ${claseActual === 'Mago' ? 'selected' : ''}>🔮 Mago</option>
                            <option value="Asesino" ${claseActual === 'Asesino' ? 'selected' : ''}>🗡️ Asesino</option>
                            <option value="Combatiente" ${claseActual === 'Combatiente' ? 'selected' : ''}>⚔️ Combatiente</option>
                            <option value="Tirador" ${claseActual === 'Tirador' ? 'selected' : ''}>🏹 Tirador</option>
                            <option value="Tanque" ${claseActual === 'Tanque' ? 'selected' : ''}>🛡️ Tanque</option>
                        </select>
                    </div>
                    <button type="button" class="btn btn-sm btn-cyan" style="width:100%;margin-top:6px;" onclick="submitModalidadClase1v1('${torneoId}', '${escapeHtml(match.ronda)}', ${match.partido})">
                        📨 Guardar Modalidad y Notificar por Correo
                    </button>
                </div>
            `;
        } else {
            html += `
                <div class="card mt-20" style="text-align:center;padding:14px;border:1px solid ${isClaseLibre ? 'var(--cyan-neon)' : 'var(--gold)'};background:rgba(0,0,0,0.35);">
                    <span style="font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:1px;font-weight:700;">Modalidad de Combate 1 vs 1:</span>
                    <div style="margin-top:6px;font-size:1.1rem;font-weight:800;color:${isClaseLibre ? 'var(--cyan-neon)' : 'var(--gold)'};">
                        ${isClaseLibre ? '⚔️ Normal / Elección Libre de Héroe' : '🛡️ Clase Obligatoria: ' + escapeHtml(claseActual.toUpperCase())}
                    </div>
                    <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">
                        ${isClaseLibre ? 'Ambos combatientes pueden elegir cualquier héroe de Mobile Legends.' : 'Ambos participantes deben combatir obligatoriamente con héroes de clase ' + escapeHtml(claseActual) + '.'}
                    </div>
                </div>
            `;
        }
    }

    // PANEL DE ADMINISTRADOR: MARCAR RESULTADO, MARCADOR Y CAPTURA
    if (isAdmin && isReady && (!match.ganador || torneo.estado === 'en curso')) {
        const bo = match.boFormat || 'Bo1';
        const presets = bo === 'Bo5' ? ['3-0', '3-1', '3-2', '2-3', '1-3', '0-3'] :
            bo === 'Bo3' ? ['2-0', '2-1', '1-2', '0-2'] :
                ['1-0', '0-1'];

        html += `
            <div class="card mt-20 admin-match-console" style="border:1px solid var(--gold);padding:20px;">
                <h4 style="color:var(--gold);font-family:'Orbitron';font-size:0.95rem;margin-bottom:12px;">
                    🔐 PANEL DE RESULTADOS (${bo})
                </h4>

                <div class="form-group">
                    <label>Seleccionar Ganador del Encuentro</label>
                    <div style="display:flex;gap:10px;margin-top:6px;">
                        <button type="button" class="btn btn-sm" id="btnWin1" style="flex:1;background:rgba(0,229,255,0.2);border:1px solid var(--cyan-neon);color:#fff;" onclick="_selectWinnerCandidate('${escapeHtml(match.equipo1)}', '${escapeHtml(match.equipo2)}')">
                            👑 ${escapeHtml(match.equipo1)}
                        </button>
                        <button type="button" class="btn btn-sm" id="btnWin2" style="flex:1;background:rgba(0,229,255,0.2);border:1px solid var(--cyan-neon);color:#fff;" onclick="_selectWinnerCandidate('${escapeHtml(match.equipo2)}', '${escapeHtml(match.equipo1)}')">
                            👑 ${escapeHtml(match.equipo2)}
                        </button>
                    </div>
                    <input type="hidden" id="modalWinnerInput" value="${escapeHtml(match.ganador || '')}">
                    <input type="hidden" id="modalLoserInput" value="${escapeHtml(match.perdedor || '')}">
                </div>

                <div class="form-group">
                    <label>Marcador de la Serie (${bo})</label>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
                        ${presets.map(p => `
                            <button type="button" class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:0.75rem;" onclick="document.getElementById('modalMarcadorInput').value='${p}'">
                                ${p}
                            </button>
                        `).join('')}
                    </div>
                    <input type="text" class="form-control" id="modalMarcadorInput" placeholder="Ej: 2 - 1" value="${escapeHtml(match.marcador || '')}">
                </div>

                <div class="form-group">
                    <label>URL de Captura de Victoria (Opcional - Imgur, Discord, Drive)</label>
                    <input type="url" class="form-control" id="modalEvidenciaInput" placeholder="https://i.imgur.com/..." value="${escapeHtml(match.evidenciaURL || '')}">
                </div>

                <button type="button" class="btn btn-gold" style="width:100%;margin-top:10px;" onclick="submitMatchResultFromModal('${torneoId}', '${escapeHtml(match.ronda)}', ${match.partido})">
                    ⚡ CONFIRMAR Y AVANZAR GANADOR
                </button>
            </div>`;
    }

    content.innerHTML = html;
    modal.classList.add('active');
}

function _renderTeamRosterForModal(teamInfo, teamName) {
    if (!teamInfo || !teamInfo.miembros || teamInfo.miembros.length === 0) {
        return `<div class="text-muted" style="font-size:0.85rem;margin-top:6px;">${escapeHtml(teamName)}</div>`;
    }
    return teamInfo.miembros.map(m => {
        const gid = m.gameId || '';
        return `
            <div class="modal-roster-row">
                <div>
                    <strong>👤 ${escapeHtml(m.nick || m.nombre || 'Jugador')}</strong>
                    <div class="text-muted" style="font-size:0.75rem;">ID: ${escapeHtml(gid)}</div>
                </div>
                ${gid ? `
                    <button type="button" class="btn btn-sm btn-outline" style="padding:3px 7px;font-size:0.7rem;" onclick="copyGameId('${escapeHtml(gid)}')">
                        📋 Copiar ID
                    </button>
                ` : ''}
            </div>`;
    }).join('');
}

function _selectWinnerCandidate(winner, loser) {
    document.getElementById('modalWinnerInput').value = winner;
    document.getElementById('modalLoserInput').value = loser;
    const btn1 = document.getElementById('btnWin1');
    const btn2 = document.getElementById('btnWin2');
    if (btn1 && btn2) {
        btn1.style.background = (btn1.textContent.indexOf(winner) !== -1) ? 'var(--green-neon)' : 'rgba(0,229,255,0.2)';
        btn1.style.color = (btn1.textContent.indexOf(winner) !== -1) ? '#000' : '#fff';
        btn2.style.background = (btn2.textContent.indexOf(winner) !== -1) ? 'var(--green-neon)' : 'rgba(0,229,255,0.2)';
        btn2.style.color = (btn2.textContent.indexOf(winner) !== -1) ? '#000' : '#fff';
    }
    showToast('Ganador seleccionado: ' + winner, 'info');
}

function closeMatchModal() {
    const modal = document.getElementById('matchModal');
    if (modal) modal.classList.remove('active');
}

function copyGameId(gameId) {
    if (!gameId) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(gameId)
            .then(() => showToast('¡Game ID copiado al portapapeles: ' + gameId, 'success'))
            .catch(() => showToast('Game ID: ' + gameId, 'info'));
    } else {
        showToast('Game ID: ' + gameId, 'info');
    }
}

function submitMatchResultFromModal(torneoId, ronda, partido) {
    const ganador = document.getElementById('modalWinnerInput').value.trim();
    const perdedor = document.getElementById('modalLoserInput').value.trim();
    const marcador = document.getElementById('modalMarcadorInput').value.trim();
    const evidencia = document.getElementById('modalEvidenciaInput').value.trim();

    if (!ganador) {
        showToast('Por favor selecciona cuál de los dos equipos es el ganador', 'error');
        return;
    }

    if (!confirm(`¿Confirmar que ${ganador} GANA el encuentro con marcador "${marcador || 'Victoria'}"?`)) return;

    showToast('Guardando resultado...', 'info');
    closeMatchModal();

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(`¡${ganador} avanza en el bracket!`, 'success');
                _fetchAndRenderTorneoDetalle(torneoId);
            } else {
                showToast((r && r.message) || 'Error al guardar resultado', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .setMatchResult(torneoId, ronda, partido, ganador, perdedor, marcador, evidencia);
}

function realizarSorteo(torneoId) {
    if (!confirm('¿Realizar el sorteo? Esto cerrará las inscripciones y generará el fixture ramificado con sus salas de partida. Los participantes con correo recibirán una notificación.')) return;
    showToast('Realizando sorteo de enfrentamientos...', 'info');

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(r.message || '¡Sorteo realizado con éxito!', 'success');
                openTorneoDetalle(torneoId);
                loadInitialData();
            } else {
                showToast((r && r.message) || 'Error al realizar sorteo', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .realizarSorteo(torneoId);
}

function eliminarFixtureAdmin(torneoId) {
    if (!confirm('¿Eliminar todo el fixture de este torneo? Los enfrentamientos y resultados se borrarán.')) return;

    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('Fixture eliminado. Puede volver a realizar el sorteo.', 'success');
                google.script.run
                    .withSuccessHandler(() => openTorneoDetalle(torneoId))
                    .cambiarEstadoTorneo(torneoId, 'cerrado');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .eliminarFixture(torneoId);
}

// ---- ASIGNAR HORA DE PARTIDO ----
function submitAsignarHora(torneoId, ronda, partido) {
    const horaInput = document.getElementById('modalHoraInput');
    if (!horaInput || !horaInput.value) {
        showToast('Selecciona una fecha y hora para el partido', 'error');
        return;
    }
    const hora = horaInput.value;
    showToast('Asignando hora y notificando jugadores...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast('¡Hora asignada y notificación enviada por correo!', 'success');
                closeMatchModal();
                _fetchAndRenderTorneoDetalle(torneoId);
            } else {
                showToast((r && r.message) || 'Error al asignar hora', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .asignarHoraPartido(torneoId, ronda, partido, hora, true);
}

// ---- SORTEO Y GUARDADO DE MODALIDAD / CLASE 1v1 ----
function sortearClase1v1() {
    const clases = ['Mago', 'Asesino', 'Combatiente', 'Tirador', 'Tanque'];
    const elegida = clases[Math.floor(Math.random() * clases.length)];
    const select = document.getElementById('modalClase1v1Select');
    if (select) {
        select.value = elegida;
        showToast(`🎲 ¡Sorteo realizado! Clase asignada: ${elegida}`, 'success');
    }
}

function submitModalidadClase1v1(torneoId, ronda, partido) {
    const select = document.getElementById('modalClase1v1Select');
    if (!select) return;
    const clase = select.value;
    showToast('Guardando modalidad y notificando por correo...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(`¡Modalidad "${clase}" guardada y notificada por correo!`, 'success');
                closeMatchModal();
                _fetchAndRenderTorneoDetalle(torneoId);
            } else {
                showToast((r && r.message) || 'Error al guardar modalidad', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .setModalidadClase1v1(torneoId, ronda, partido, clase, true);
}

// ---- ACTIVADOR DE RECORDATORIOS AUTOMÁTICOS ----
function activarRecordatoriosTrigger() {
    showToast('Instalando activador automático en Google Apps Script...', 'info');
    google.script.run
        .withSuccessHandler(r => {
            if (r && r.success) {
                showToast(r.message || 'Activador automático instalado exitosamente', 'success');
            } else {
                showToast((r && r.message) || 'Error al instalar activador', 'error');
            }
        })
        .withFailureHandler(e => showToast('Error: ' + e.message, 'error'))
        .instalarTriggerRecordatorios();
}

// ---- COMUNICADO GENERAL POR CORREO A PARTICIPANTES Y SUPLENTES ----
function openComunicadoModal() {
    const m = document.getElementById('comunicadoModal');
    if (m) m.classList.add('active');
}

function closeComunicadoModal() {
    const m = document.getElementById('comunicadoModal');
    if (m) m.classList.remove('active');
}

function abrirComunicadoTorneo(torneoId, nombre, tipo) {
    const content = document.getElementById('comunicadoModalContent') || document.getElementById('editModalContent');
    if (!content) return;

    const rolTexto = (adminRol === 'moderador') ? 'Moderador' : 'Administrador';
    const autorNombre = (adminInfo && adminInfo.nombre) ? adminInfo.nombre : rolTexto;

    content.innerHTML = `
        <h2 style="font-family:'Orbitron';color:var(--cyan-neon);font-size:1rem;margin-bottom:8px;">
            📢 ENVIAR COMUNICADO A PARTICIPANTES
        </h2>
        <p style="font-size:0.85rem;color:var(--text-secondary);margin-bottom:14px;">
            Torneo: <strong style="color:var(--gold);">${escapeHtml(nombre)}</strong>
            <span class="badge badge-cyan" style="margin-left:6px;">${escapeHtml(tipo || '')}</span>
            <br><span style="font-size:0.78rem;color:var(--text-muted);">Se enviará por correo a todos los participantes titulares y suplentes registrados (puedes enviar las veces que necesites).</span>
        </p>

        <div class="form-group">
            <label>Asunto del Correo (opcional)</label>
            <input type="text" class="form-control" id="comunicadoAsunto" placeholder="Ej: Aviso importante sobre inicio de partidas">
        </div>

        <div class="form-group">
            <label>Mensaje para los Participantes</label>
            <textarea class="form-control" id="comunicadoMensaje" rows="5" placeholder="Escribe aquí el comunicado oficial para todos los jugadores y suplentes..."></textarea>
        </div>

        <div style="padding:10px 12px;background:rgba(0,229,255,0.06);border:1px solid rgba(0,229,255,0.25);border-radius:6px;font-size:0.8rem;color:var(--text-secondary);margin-bottom:14px;">
            ✍️ <strong>Firma automática al final del correo:</strong><br>
            <span style="color:var(--cyan-neon);font-weight:700;">${escapeHtml(rolTexto)} ${escapeHtml(autorNombre)} de Core Invader Team</span>
        </div>

        <div id="comunicadoStatusBox" style="display:none;margin-bottom:12px;padding:8px 12px;border-radius:6px;font-size:0.85rem;"></div>

        <button type="button" class="btn btn-gold" id="btnEnviarComunicado" style="width:100%;" onclick="enviarComunicadoTorneoSubmit('${torneoId}')">
            📨 ENVIAR COMUNICADO POR CORREO
        </button>
    `;

    if (document.getElementById('comunicadoModal')) openComunicadoModal();
    else openEditModal();
}

function enviarComunicadoTorneoSubmit(torneoId) {
    _ejecutarEnvioComunicado(
        torneoId,
        'comunicadoAsunto',
        'comunicadoMensaje',
        'btnEnviarComunicado',
        'comunicadoStatusBox',
        '📨 ENVIAR COMUNICADO POR CORREO'
    );
}

function enviarComunicadoInline() {
    const selectEl = document.getElementById('comunicadoTorneoSelect');
    const torneoId = selectEl ? selectEl.value : '';
    if (!torneoId) {
        showToast('Selecciona un torneo activo para enviar el comunicado', 'error');
        return;
    }
    _ejecutarEnvioComunicado(
        torneoId,
        'comunicadoInlineAsunto',
        'comunicadoInlineMensaje',
        'btnEnviarComunicadoInline',
        'comunicadoInlineStatusBox',
        '📨 ENVIAR COMUNICADO A TODOS'
    );
}

function _ejecutarEnvioComunicado(torneoId, asuntoId, msgId, btnId, statusId, btnDefaultText) {
    const asuntoEl = document.getElementById(asuntoId);
    const msgEl = document.getElementById(msgId);
    const btn = document.getElementById(btnId);
    const statusBox = document.getElementById(statusId);

    const asunto = asuntoEl ? asuntoEl.value.trim() : '';
    const mensaje = msgEl ? msgEl.value.trim() : '';

    if (!mensaje) {
        showToast('Escribe el mensaje que deseas enviar', 'error');
        return;
    }

    const rolEnviar = (adminRol === 'moderador') ? 'moderador' : 'admin';
    const autorNombre = (adminInfo && adminInfo.nombre) ? adminInfo.nombre : (rolEnviar === 'moderador' ? 'Moderador' : 'Administrador');

    if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ Enviando correos...';
    }
    showToast('Enviando comunicado a participantes y suplentes...', 'info');

    google.script.run
        .withSuccessHandler(r => {
            if (btn) {
                btn.disabled = false;
                btn.textContent = btnDefaultText;
            }
            if (r && r.success) {
                showToast(`¡Comunicado enviado a ${r.enviados} correo(s)!`, 'success');
                if (asuntoEl) asuntoEl.value = '';
                if (msgEl) msgEl.value = '';
                if (statusBox) {
                    statusBox.style.display = 'block';
                    statusBox.style.background = 'rgba(0, 230, 118, 0.12)';
                    statusBox.style.border = '1px solid #00e676';
                    statusBox.style.color = '#00e676';
                    statusBox.textContent = `✅ Último comunicado enviado con éxito a ${r.enviados} correo(s) (participantes y suplentes). Puedes enviar otro si lo deseas.`;
                }
            } else {
                const errMsg = (r && r.message) || 'No se pudo enviar el comunicado';
                showToast(errMsg, 'error');
                if (statusBox) {
                    statusBox.style.display = 'block';
                    statusBox.style.background = 'rgba(255, 82, 82, 0.12)';
                    statusBox.style.border = '1px solid #ff5252';
                    statusBox.style.color = '#ff5252';
                    statusBox.textContent = '❌ ' + errMsg;
                }
            }
        })
        .withFailureHandler(e => {
            if (btn) {
                btn.disabled = false;
                btn.textContent = btnDefaultText;
            }
            showToast('Error: ' + e.message, 'error');
        })
        .enviarComunicadoTorneo(torneoId, asunto, mensaje, autorNombre, rolEnviar);
}

// ============================================================
// SISTEMA DE USUARIOS / JUGADORES (GOOGLE + CORREO + PERFIL)
// ============================================================

function isUserAuthorized() {
    return Boolean(currentUser || isAdmin);
}

function _syncAdminRoleFromUser(user) {
    const rol = (user && user.rol) ? String(user.rol).trim().toLowerCase() : 'usuario';
    if (rol === 'admin' || rol === 'moderador') {
        isAdmin = true;
        adminRol = rol;
        adminInfo = {
            success: true,
            nombre: user.nombre || user.nick || (rol === 'moderador' ? 'Moderador' : 'Administrador'),
            email: user.email,
            rol: rol,
            user: user
        };
        _applyRolUI();
    } else {
        isAdmin = false;
        adminRol = 'usuario';
        adminInfo = null;
        if (currentSection === 'admin') {
            showSection('inicio');
        }
    }
}

function restoreUserSession() {
    try {
        const raw = localStorage.getItem('coreinvaders_user');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.email) {
                currentUser = parsed;
                _syncAdminRoleFromUser(parsed);
            }
        }
    } catch (e) {
        currentUser = null;
        isAdmin = false;
        adminInfo = null;
    }
    updateUserNavUI();

    if (currentUser && currentUser.email && typeof google !== 'undefined' && google.script && google.script.run) {
        google.script.run
            .withSuccessHandler(r => {
                if (r && r.success && r.user) {
                    const prevToken = (currentUser && currentUser.adminToken) ? String(currentUser.adminToken) : '';
                    const refreshed = Object.assign({}, r.user);
                    const refRol = refreshed.rol ? String(refreshed.rol).trim().toLowerCase() : 'usuario';
                    if (!refreshed.adminToken && prevToken && (refRol === 'admin' || refRol === 'moderador')) {
                        refreshed.adminToken = prevToken;
                    }
                    if (refRol !== 'admin' && refRol !== 'moderador') {
                        delete refreshed.adminToken;
                    }
                    currentUser = refreshed;
                    _syncAdminRoleFromUser(refreshed);
                    try { localStorage.setItem('coreinvaders_user', JSON.stringify(refreshed)); } catch (ex) { }
                    updateUserNavUI();
                    try {
                        if (window.CoreAndroid && typeof window.CoreAndroid.onUserSessionUpdated === 'function') {
                            window.CoreAndroid.onUserSessionUpdated(JSON.stringify(refreshed));
                        }
                    } catch (eBridge) { }
                }
            })
            .getUsuarioPerfil(currentUser.email);
    }
}

function saveUserSession(user) {
    const prevToken = (currentUser && currentUser.adminToken) ? String(currentUser.adminToken) : '';
    const nextUser = Object.assign({}, user || {});
    const nextRol = nextUser.rol ? String(nextUser.rol).trim().toLowerCase() : 'usuario';
    if (!nextUser.adminToken && prevToken && (nextRol === 'admin' || nextRol === 'moderador')) {
        nextUser.adminToken = prevToken;
    }
    if (nextRol !== 'admin' && nextRol !== 'moderador') {
        delete nextUser.adminToken;
    }
    currentUser = nextUser;
    _syncAdminRoleFromUser(nextUser);
    try {
        localStorage.setItem('coreinvaders_user', JSON.stringify(nextUser));
    } catch (e) { }
    updateUserNavUI();
    try {
        if (window.CoreAndroid && typeof window.CoreAndroid.onUserSessionUpdated === 'function') {
            window.CoreAndroid.onUserSessionUpdated(JSON.stringify(nextUser));
        }
    } catch (eBridge) { }
}

function logoutUser() {
    currentUser = null;
    isAdmin = false;
    adminInfo = null;
    adminRol = 'usuario';
    try {
        localStorage.removeItem('coreinvaders_user');
    } catch (e) { }
    updateUserNavUI();
    closeUserProfileModal();
    showToast('Has cerrado tu sesión', 'info');

    try {
        if (window.CoreAndroid && typeof window.CoreAndroid.onUserLoggedOut === 'function') {
            window.CoreAndroid.onUserLoggedOut();
        }
    } catch (eBridge) { }

    if (currentSection === 'torneo') loadTorneoRegistro();
    else if (currentSection === 'historial') loadHistorial();
    else if (currentSection === 'chat') loadChat();
    else if (currentSection === 'admin' || currentSection === 'torneo-detalle') showSection('inicio');
}

function updateUserNavUI() {
    const btn = document.getElementById('navUserBtn');
    const adminItem = document.getElementById('navAdminItem');
    const adminBtn = document.getElementById('navAdminBtn');

    if (btn) {
        if (currentUser) {
            const display = currentUser.nick || currentUser.nombre || currentUser.email;
            btn.innerHTML = `<span class="user-online-dot"></span> 👤 ${escapeHtml(display)}`;
            btn.classList.add('is-logged-in');
            btn.title = 'Ver o editar mi perfil (' + currentUser.email + ')';
        } else {
            btn.innerHTML = '👤 Iniciar Sesión';
            btn.classList.remove('is-logged-in');
            btn.title = 'Iniciar sesión o registrarse como jugador';
        }
    }

    if (adminItem && adminBtn) {
        const userRol = currentUser && currentUser.rol ? String(currentUser.rol).toLowerCase() : '';
        if (isAdmin && (userRol === 'admin' || userRol === 'moderador' || adminRol === 'admin' || adminRol === 'moderador')) {
            const effRol = (userRol === 'admin' || userRol === 'moderador') ? userRol : adminRol;
            adminItem.style.display = 'list-item';
            adminBtn.innerHTML = effRol === 'moderador' ? '🛡️ Panel Mod' : '👑 Panel Admin';
            adminBtn.title = effRol === 'moderador'
                ? 'Acceso Moderador (Torneos, Noticias, Banners y Clan)'
                : 'Acceso Administrador Total';
        } else {
            adminItem.style.display = 'none';
        }
    }
}

function handleNavUserClick() {
    closeMobileMenu();
    if (currentUser) {
        openUserProfileModal();
    } else {
        openUserAuthModal();
    }
}

function renderAuthGate(containerId, title, desc, afterAuthCb) {
    const el = document.getElementById(containerId);
    if (!el) return;
    window._authGateCallbacks = window._authGateCallbacks || {};
    window._authGateCallbacks[containerId] = afterAuthCb || null;

    el.innerHTML = `
        <div class="card auth-gate-card animate-in">
            <div class="auth-gate-icon">🛡️</div>
            <h3 style="font-family:'Orbitron',sans-serif;color:var(--cyan-neon);font-size:1.15rem;margin-bottom:10px;">
                ${escapeHtml(title)}
            </h3>
            <p style="color:var(--text-secondary);font-size:0.95rem;max-width:520px;margin:0 auto 22px;line-height:1.6;">
                ${escapeHtml(desc)}
            </p>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                <button type="button" class="btn btn-gold" onclick="openUserAuthModal(window._authGateCallbacks['${containerId}'], 'login')">
                    🔑 INICIAR SESIÓN
                </button>
                <button type="button" class="btn btn-cyan" onclick="openUserAuthModal(window._authGateCallbacks['${containerId}'], 'register')">
                    📝 REGISTRARSE
                </button>
            </div>
        </div>
    `;
}

function openUserAuthModal(afterAuthCb, defaultTab) {
    pendingAuthAction = (typeof afterAuthCb === 'function') ? afterAuthCb : null;
    const activeTab = (defaultTab === 'register') ? 'register' : 'login';

    const modal = document.getElementById('userAuthModal');
    const content = document.getElementById('userAuthModalContent');
    if (!modal || !content) return;

    const authModalLogoHtml = _activeSiteLogoUrl
        ? `<img src="${escapeHtml(_activeSiteLogoUrl)}" alt="CoreInvaders" style="width:54px;height:54px;border-radius:50%;border:2px solid var(--cyan-neon);object-fit:cover;margin-bottom:8px;">`
        : '';

    content.innerHTML = `
        <div style="text-align:center;margin-bottom:12px;">
            ${authModalLogoHtml}
            <h2 style="font-family:'Orbitron';color:var(--cyan-neon);font-size:1.15rem;margin:0 0 4px;">
                🎮 ACCESO COREINVADERS
            </h2>
            <p style="font-size:0.82rem;color:var(--text-muted);margin:0;">
                Ingresa con tu correo electrónico y contraseña, o crea una cuenta nueva con PIN de verificación.
            </p>
        </div>

        <div id="authModeTabs" class="auth-mode-tabs">
            <button type="button" class="auth-mode-tab ${activeTab === 'login' ? 'active' : ''}" id="tabBtnAuthLogin" onclick="switchAuthModalTab('login')">
                🔑 Iniciar Sesión
            </button>
            <button type="button" class="auth-mode-tab ${activeTab === 'register' ? 'active' : ''}" id="tabBtnAuthRegister" onclick="switchAuthModalTab('register')">
                📝 Registrarse
            </button>
        </div>

        <!-- TAB 1: INICIAR SESIÓN (CUALQUIER CORREO + CONTRASEÑA) -->
        <div id="authLoginPane" style="display:${activeTab === 'login' ? 'block' : 'none'};">
            <div class="form-group">
                <label>📧 Correo Electrónico o Usuario</label>
                <input type="text" inputmode="email" class="form-control" id="authLoginEmail" placeholder="tucorreo@gmail.com / hotmail.com">
            </div>
            <div class="form-group">
                <label>🔒 Contraseña</label>
                <div class="password-input-wrap">
                    <input type="password" class="form-control" id="authLoginPass" placeholder="Tu contraseña"
                        onkeypress="if(event.key==='Enter') submitPasswordLogin()">
                    <button type="button" class="password-eye-btn" onclick="togglePasswordVisibility('authLoginPass', this)" aria-label="Mostrar u ocultar contraseña">👁️</button>
                </div>
            </div>
            <div style="text-align:right;margin:-6px 0 12px;">
                <button type="button" class="forgot-link-btn" onclick="switchAuthModalTab('forgot')">
                    🔑 ¿Olvidaste tu contraseña?
                </button>
            </div>
            <button type="button" class="btn btn-gold" id="btnSubmitPasswordLogin" style="width:100%;" onclick="submitPasswordLogin()">
                🔓 INICIAR SESIÓN
            </button>
            <div style="text-align:center;margin-top:14px;font-size:0.84rem;color:var(--text-secondary);">
                ¿Eres nuevo? <button type="button" class="btn btn-sm btn-outline" style="margin-left:6px;" onclick="switchAuthModalTab('register')">Crear cuenta</button>
            </div>
        </div>

        <!-- TAB 2: REGISTRARSE (CUALQUIER CORREO CON PIN DE CONFIRMACIÓN) -->
        <div id="authRegisterPane" style="display:${activeTab === 'register' ? 'block' : 'none'};">
            <p style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:12px;">
                Ingresa cualquier correo electrónico (Gmail, Hotmail, Outlook, etc.) para recibir un PIN de 6 dígitos y crear tu contraseña y perfil.
            </p>

            <div class="form-group">
                <label>📧 Tu Correo Electrónico</label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <input type="email" class="form-control" id="authRegEmail" placeholder="tucorreo@dominio.com" style="flex:1;min-width:185px;">
                    <button type="button" class="btn btn-cyan" id="btnSendAuthCode" onclick="requestRegEmailPin()">
                        📨 Enviar PIN
                    </button>
                </div>
            </div>

            <div id="authEmailCodeStep" style="display:none;margin-top:12px;padding:14px;border:1px solid rgba(0,229,255,0.3);border-radius:10px;background:rgba(0,229,255,0.04);">
                <p id="authCodeHint" style="font-size:0.82rem;color:var(--gold);margin-bottom:12px;"></p>

                <div class="form-group">
                    <label>🔑 PIN de Confirmación (6 dígitos)</label>
                    <input type="text" class="form-control" id="authCodeInput" maxlength="6" placeholder="Ej: 123456" style="letter-spacing:4px;font-weight:700;text-align:center;font-size:1.1rem;">
                </div>
                <div class="form-group">
                    <label>🔒 Crea una Contraseña (mín. 6 caracteres)</label>
                    <div class="password-input-wrap">
                        <input type="password" class="form-control" id="authRegPassword" placeholder="Tu nueva contraseña">
                        <button type="button" class="password-eye-btn" onclick="togglePasswordVisibility('authRegPassword', this)" aria-label="Mostrar u ocultar contraseña">👁️</button>
                    </div>
                </div>
                <div class="form-group">
                    <label>Nombre Completo</label>
                    <input type="text" class="form-control" id="authRegNombre" placeholder="Tu nombre real">
                </div>
                <div class="form-group">
                    <label>Nick en el Juego (Mobile Legends)</label>
                    <input type="text" class="form-control" id="authRegNick" placeholder="Tu nick exacto en MLBB">
                </div>
                <div class="form-group">
                    <label>🆔 ID del Juego (Mobile Legends)</label>
                    <input type="text" class="form-control" id="authRegGameId" placeholder="Ej: 123456789 (1234)">
                </div>
                <div class="form-group">
                    <label>📱 Número de Teléfono con WhatsApp</label>
                    <input type="tel" class="form-control" id="authRegTelefono" placeholder="Ej: +51 987654321">
                </div>

                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                    <button type="button" class="btn btn-gold" id="btnVerifyAuthCode" style="flex:1;" onclick="submitEmailRegisterComplete()">
                        ✅ CREAR CUENTA Y ENTRAR
                    </button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="requestRegEmailPin()">
                        🔄 Reenviar PIN
                    </button>
                </div>
            </div>
        </div>

        <!-- TAB 3: OLVIDÉ MI CONTRASEÑA (CORREO -> PIN 5 MIN -> CAMBIO X2 CON PREVIEW) -->
        <div id="authForgotPane" style="display:none;">
            <div style="padding:10px 12px;border-radius:10px;background:rgba(255,171,0,0.06);border:1px solid rgba(255,171,0,0.3);margin-bottom:14px;">
                <div style="font-size:0.86rem;font-weight:700;color:var(--gold);margin-bottom:4px;">
                    🔑 RECUPERAR CONTRASEÑA
                </div>
                <p style="font-size:0.78rem;color:var(--text-secondary);margin:0;">
                    Ingresa tu correo registrado. Si coincide con una cuenta, recibirás un PIN válido por 5 minutos para definir tu nueva clave.
                </p>
            </div>

            <div class="form-group">
                <label>📧 Correo de tu Cuenta</label>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <input type="email" class="form-control" id="forgotEmailInput" placeholder="tucorreo@dominio.com" style="flex:1;min-width:185px;">
                    <button type="button" class="btn btn-cyan" id="btnSendForgotPin" onclick="requestForgotPasswordPin()">
                        📨 Enviar PIN
                    </button>
                </div>
            </div>

            <div id="forgotStepPin" style="display:none;margin-top:12px;padding:14px;border:1px solid rgba(0,229,255,0.3);border-radius:10px;background:rgba(0,229,255,0.04);">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                    <span style="font-size:0.82rem;color:var(--gold);font-weight:700;">⏳ Ingresa el PIN enviado a tu correo</span>
                    <span id="forgotPinCountdown" style="font-size:0.78rem;color:var(--cyan-neon);font-weight:700;">05:00</span>
                </div>
                <div class="form-group">
                    <input type="text" class="form-control" id="forgotPinInput" maxlength="6" placeholder="PIN de 6 dígitos"
                        style="letter-spacing:4px;font-weight:700;text-align:center;font-size:1.1rem;">
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-gold" id="btnVerifyForgotPin" style="flex:1;" onclick="verifyForgotPasswordPin()">
                        ✅ VALIDAR PIN
                    </button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="requestForgotPasswordPin()">
                        🔄 Reenviar
                    </button>
                </div>
            </div>

            <div id="forgotStepNewPass" style="display:none;margin-top:12px;padding:14px;border:1px solid rgba(0,230,118,0.4);border-radius:10px;background:rgba(0,230,118,0.05);">
                <div style="font-size:0.82rem;color:var(--green-neon);font-weight:700;margin-bottom:10px;">
                    ✅ PIN verificado. Escribe tu nueva contraseña 2 veces para confirmar:
                </div>
                <div class="form-group">
                    <label>🔒 Nueva Contraseña (mín. 6 caracteres)</label>
                    <div class="password-input-wrap">
                        <input type="password" class="form-control" id="forgotNewPass" placeholder="Nueva contraseña" oninput="checkForgotPasswordsMatch()">
                        <button type="button" class="password-eye-btn" onclick="togglePasswordVisibility('forgotNewPass', this)" aria-label="Previsualizar contraseña">👁️</button>
                    </div>
                </div>
                <div class="form-group">
                    <label>🔒 Repite la Nueva Contraseña</label>
                    <div class="password-input-wrap">
                        <input type="password" class="form-control" id="forgotConfirmPass" placeholder="Confirma la contraseña" oninput="checkForgotPasswordsMatch()">
                        <button type="button" class="password-eye-btn" onclick="togglePasswordVisibility('forgotConfirmPass', this)" aria-label="Previsualizar confirmación">👁️</button>
                    </div>
                </div>
                <div id="forgotMatchHint" style="font-size:0.78rem;margin:-4px 0 12px;font-weight:600;"></div>
                <button type="button" class="btn btn-gold" id="btnSaveForgotPass" style="width:100%;" onclick="submitForgotPasswordReset()">
                    💾 CAMBIAR CONTRASEÑA
                </button>
            </div>

            <div style="text-align:center;margin-top:14px;">
                <button type="button" class="btn btn-sm btn-outline" onclick="switchAuthModalTab('login')">
                    ← Volver a Iniciar Sesión
                </button>
            </div>
        </div>
    `;

    modal.classList.add('active');
}

function togglePasswordVisibility(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const willShow = inp.type === 'password';
    inp.type = willShow ? 'text' : 'password';
    if (btn) btn.textContent = willShow ? '🙈' : '👁️';
}

let _forgotPinTimerInterval = null;
function _stopForgotPinTimer() {
    if (_forgotPinTimerInterval) {
        clearInterval(_forgotPinTimerInterval);
        _forgotPinTimerInterval = null;
    }
}

function _startForgotPinTimer(seconds) {
    _stopForgotPinTimer();
    const label = document.getElementById('forgotPinCountdown');
    let rem = Math.max(0, Number(seconds) || 300);
    function tick() {
        const m = String(Math.floor(rem / 60)).padStart(2, '0');
        const s = String(rem % 60).padStart(2, '0');
        if (label) {
            label.textContent = rem > 0 ? `${m}:${s}` : 'Expirado';
            label.style.color = rem > 0 ? 'var(--cyan-neon)' : 'var(--red-neon)';
        }
        if (rem <= 0) {
            _stopForgotPinTimer();
            return;
        }
        rem--;
    }
    tick();
    _forgotPinTimerInterval = setInterval(tick, 1000);
}

function switchAuthModalTab(tab) {
    const loginPane = document.getElementById('authLoginPane');
    const regPane = document.getElementById('authRegisterPane');
    const forgotPane = document.getElementById('authForgotPane');
    const tabsBar = document.getElementById('authModeTabs');
    const btnL = document.getElementById('tabBtnAuthLogin');
    const btnR = document.getElementById('tabBtnAuthRegister');
    if (tabsBar) tabsBar.style.display = tab === 'forgot' ? 'none' : 'grid';
    if (loginPane) loginPane.style.display = tab === 'login' ? 'block' : 'none';
    if (regPane) regPane.style.display = tab === 'register' ? 'block' : 'none';
    if (forgotPane) {
        forgotPane.style.display = tab === 'forgot' ? 'block' : 'none';
        if (tab === 'forgot') {
            const lEmail = (document.getElementById('authLoginEmail')?.value || '').trim();
            const fEmailEl = document.getElementById('forgotEmailInput');
            if (fEmailEl && lEmail && lEmail.includes('@') && !fEmailEl.value) {
                fEmailEl.value = lEmail;
            }
        }
    }
    if (btnL) btnL.classList.toggle('active', tab === 'login');
    if (btnR) btnR.classList.toggle('active', tab === 'register');
}

function closeUserAuthModal() {
    _stopForgotPinTimer();
    const modal = document.getElementById('userAuthModal');
    if (modal) modal.classList.remove('active');
}

function requestForgotPasswordPin() {
    const emailEl = document.getElementById('forgotEmailInput');
    const email = emailEl ? emailEl.value.trim() : '';
    const btn = document.getElementById('btnSendForgotPin');

    if (!isValidEmailAddress(email)) {
        showToast('Ingresa un correo electrónico válido', 'error');
        if (emailEl) emailEl.focus();
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Enviando...'; }
    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '📨 Enviar PIN'; }
            if (r && r.success) {
                const pinStep = document.getElementById('forgotStepPin');
                const passStep = document.getElementById('forgotStepNewPass');
                if (pinStep) pinStep.style.display = 'block';
                if (passStep) passStep.style.display = 'none';
                window._forgotPinVerified = false;
                _startForgotPinTimer(r.expiresInSeconds || 300);
                showToast('PIN enviado a tu correo (válido por 5 minutos) ✉️', 'success');
            } else {
                showToast((r && r.message) || 'No se encontró una cuenta con ese correo', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '📨 Enviar PIN'; }
            showToast('Error: ' + e.message, 'error');
        })
        .solicitarPinRecuperacionPassword(email);
}

function verifyForgotPasswordPin() {
    const email = (document.getElementById('forgotEmailInput')?.value || '').trim();
    const codigo = (document.getElementById('forgotPinInput')?.value || '').trim();
    const btn = document.getElementById('btnVerifyForgotPin');

    if (!codigo || codigo.length < 4) {
        showToast('Ingresa el código PIN de 6 dígitos enviado a tu correo', 'error');
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Validando...'; }
    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '✅ VALIDAR PIN'; }
            if (r && r.success) {
                window._forgotPinVerified = true;
                window._forgotVerifiedEmail = email;
                window._forgotVerifiedPin = codigo;
                const passStep = document.getElementById('forgotStepNewPass');
                const emailInput = document.getElementById('forgotEmailInput');
                const pinInput = document.getElementById('forgotPinInput');
                if (emailInput) emailInput.readOnly = true;
                if (pinInput) pinInput.readOnly = true;
                if (passStep) passStep.style.display = 'block';
                showToast('¡PIN correcto! Ahora escribe tu nueva contraseña 2 veces.', 'success');
            } else {
                window._forgotPinVerified = false;
                showToast((r && r.message) || 'PIN incorrecto o expirado', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '✅ VALIDAR PIN'; }
            showToast('Error: ' + e.message, 'error');
        })
        .verificarPinRecuperacion(email, codigo);
}

function checkForgotPasswordsMatch() {
    const p1 = document.getElementById('forgotNewPass')?.value || '';
    const p2 = document.getElementById('forgotConfirmPass')?.value || '';
    const hint = document.getElementById('forgotMatchHint');
    if (!hint) return;
    if (!p1 && !p2) {
        hint.textContent = '';
        return;
    }
    if (p1.length < 6) {
        hint.textContent = '⚠️ Debe tener al menos 6 caracteres';
        hint.style.color = 'var(--gold)';
    } else if (!p2) {
        hint.textContent = '✏️ Confirma escribiendo la contraseña por segunda vez';
        hint.style.color = 'var(--text-secondary)';
    } else if (p1 === p2) {
        hint.textContent = '✅ Las contraseñas coinciden';
        hint.style.color = 'var(--green-neon)';
    } else {
        hint.textContent = '❌ Las contraseñas no coinciden';
        hint.style.color = 'var(--red-neon)';
    }
}

function submitForgotPasswordReset() {
    if (!window._forgotPinVerified) {
        showToast('Primero valida el código PIN', 'error');
        return;
    }
    const email = window._forgotVerifiedEmail || (document.getElementById('forgotEmailInput')?.value || '').trim();
    const codigo = window._forgotVerifiedPin || (document.getElementById('forgotPinInput')?.value || '').trim();
    const p1 = (document.getElementById('forgotNewPass')?.value || '').trim();
    const p2 = (document.getElementById('forgotConfirmPass')?.value || '').trim();
    const btn = document.getElementById('btnSaveForgotPass');

    if (p1.length < 6) {
        showToast('La nueva contraseña debe tener al menos 6 caracteres', 'error');
        return;
    }
    if (p1 !== p2) {
        showToast('Las contraseñas no coinciden. Revísalas usando el botón de previsualizar.', 'error');
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando...'; }
    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '💾 CAMBIAR CONTRASEÑA'; }
            if (r && r.success) {
                _stopForgotPinTimer();
                window._forgotPinVerified = false;
                showToast('¡Contraseña cambiada con éxito! Ya puedes iniciar sesión.', 'success');
                const loginEmail = document.getElementById('authLoginEmail');
                const loginPass = document.getElementById('authLoginPass');
                if (loginEmail) loginEmail.value = email;
                if (loginPass) loginPass.value = '';
                switchAuthModalTab('login');
            } else {
                showToast((r && r.message) || 'No se pudo cambiar la contraseña', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '💾 CAMBIAR CONTRASEÑA'; }
            showToast('Error: ' + e.message, 'error');
        })
        .restablecerPasswordConPin(email, codigo, p1, p2);
}

function submitPasswordLogin() {
    const email = (document.getElementById('authLoginEmail')?.value || '').trim();
    const pass = document.getElementById('authLoginPass')?.value || '';
    const btn = document.getElementById('btnSubmitPasswordLogin');

    if (!email || !pass) {
        showToast('Ingresa tu correo y contraseña', 'error');
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Verificando...'; }
    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '🔓 INICIAR SESIÓN'; }
            if (r && r.success && r.user) {
                saveUserSession(r.user);
                closeUserAuthModal();
                showToast(`¡Bienvenido, ${r.user.nick || r.user.nombre}!`, 'success');
                _runAfterUserAuth();
            } else {
                showToast((r && r.message) || 'Correo o contraseña incorrectos', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '🔓 INICIAR SESIÓN'; }
            showToast('Error: ' + e.message, 'error');
        })
        .loginUsuario(email, pass);
}

function requestRegEmailPin() {
    const emailEl = document.getElementById('authRegEmail');
    const btn = document.getElementById('btnSendAuthCode');
    const email = emailEl ? emailEl.value.trim() : '';

    if (!isValidEmailAddress(email)) {
        showToast('Ingresa un correo electrónico válido (ej: nombre@dominio.com)', 'error');
        if (emailEl) emailEl.focus();
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Enviando PIN...'; }
    showToast('Enviando PIN de confirmación a tu correo...', 'info');

    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '📨 Enviar PIN'; }
            if (r && r.success) {
                const step = document.getElementById('authEmailCodeStep');
                const hint = document.getElementById('authCodeHint');
                if (step) step.style.display = 'block';
                if (hint) {
                    hint.innerHTML = `✉️ Enviamos un PIN de 6 dígitos a <strong>${escapeHtml(r.email)}</strong>. Ingrésalo y crea tu contraseña y datos de jugador:`;
                }
                showToast('¡PIN enviado! Revisa tu bandeja o spam ✉️', 'success');
            } else {
                if (r && r.alreadyExists) {
                    const loginEmail = document.getElementById('authLoginEmail');
                    if (loginEmail) loginEmail.value = email;
                    switchAuthModalTab('login');
                }
                showToast((r && r.message) || 'No se pudo enviar el PIN', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '📨 Enviar PIN'; }
            showToast('Error: ' + e.message, 'error');
        })
        .iniciarRegistroCorreo(email);
}

function submitEmailRegisterComplete() {
    const email = (document.getElementById('authRegEmail')?.value || '').trim();
    const codigo = (document.getElementById('authCodeInput')?.value || '').trim();
    const password = (document.getElementById('authRegPassword')?.value || '').trim();
    const nombre = (document.getElementById('authRegNombre')?.value || '').trim();
    const nick = (document.getElementById('authRegNick')?.value || '').trim();
    const rawGameId = (document.getElementById('authRegGameId')?.value || '').trim();
    const gameId = parseAndNormalizeMLBBId(rawGameId);
    const telefono = (document.getElementById('authRegTelefono')?.value || '').trim();
    const btn = document.getElementById('btnVerifyAuthCode');

    if (!codigo) {
        showToast('Ingresa el PIN de 6 dígitos enviado a tu correo', 'error');
        return;
    }
    if (password.length < 6) {
        showToast('La contraseña debe tener al menos 6 caracteres', 'error');
        return;
    }
    if (!nombre || !nick || !telefono) {
        showToast('Completa tu Nombre, Nick en el juego y Teléfono con WhatsApp', 'error');
        return;
    }
    if (!gameId) {
        showToast('Ingresa tu ID del Juego válido en formato: 123456789 (1234)', 'error');
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Creando cuenta...'; }
    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '✅ CREAR CUENTA Y ENTRAR'; }
            if (r && r.success && r.user) {
                saveUserSession(r.user);
                closeUserAuthModal();
                showToast(`¡Cuenta creada! Bienvenido, ${r.user.nick}`, 'success');
                _runAfterUserAuth();
            } else {
                showToast((r && r.message) || 'No se pudo completar el registro', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '✅ CREAR CUENTA Y ENTRAR'; }
            showToast('Error: ' + e.message, 'error');
        })
        .completarRegistroCorreo(email, codigo, password, nombre, nick, telefono, gameId);
}

function _runAfterUserAuth() {
    const cb = pendingAuthAction;
    pendingAuthAction = null;
    if (typeof cb === 'function') {
        cb();
        return;
    }
    if (currentSection === 'torneo') loadTorneoRegistro();
    else if (currentSection === 'historial') loadHistorial();
    else if (currentSection === 'chat') loadChat();
}

function openUserProfileModal() {
    if (!currentUser) {
        openUserAuthModal();
        return;
    }
    const modal = document.getElementById('userProfileModal');
    const content = document.getElementById('userProfileModalContent');
    if (!modal || !content) return;

    const methodBadge = currentUser.metodoAuth === 'google'
        ? '<span class="badge badge-cyan">G Google Enlazado</span>'
        : '<span class="badge badge-gold">📧 Correo Verificado</span>';
    const rolBadge = currentUser.rol === 'admin'
        ? '<span class="badge-role badge-role-admin" style="margin-left:6px;">👑 Administrador (Acceso Total)</span>'
        : (currentUser.rol === 'moderador' ? '<span class="badge-role badge-role-mod" style="margin-left:6px;">🛡️ Moderador (Acceso Parcial)</span>' : '');
    const staffPanelBtn = (currentUser.rol === 'admin' || currentUser.rol === 'moderador')
        ? `<div style="margin-bottom:16px;">
             <button type="button" class="btn btn-gold" style="width:100%;" onclick="closeUserProfileModal(); showSection('admin');">
               ${currentUser.rol === 'moderador' ? '🛡️ ABRIR PANEL DE MODERADOR' : '👑 ABRIR PANEL DE ADMINISTRACIÓN'}
             </button>
           </div>`
        : '';

    content.innerHTML = `
        <h2 style="font-family:'Orbitron';color:var(--gold);font-size:1.15rem;margin-bottom:8px;text-align:center;">
            👤 MI PERFIL DE JUGADOR
        </h2>
        <div style="text-align:center;margin-bottom:16px;">
            <div style="font-size:0.88rem;color:var(--text-secondary);margin-bottom:6px;">${escapeHtml(currentUser.email)}</div>
            ${methodBadge}${rolBadge}
        </div>
        ${staffPanelBtn}

        <div class="form-group">
            <label>Nombre Completo</label>
            <input type="text" class="form-control" id="profNombre" value="${escapeHtml(currentUser.nombre || '')}">
        </div>
        <div class="form-group">
            <label>Nick del Juego (Mobile Legends)</label>
            <input type="text" class="form-control" id="profNick" value="${escapeHtml(currentUser.nick || '')}">
        </div>
        <div class="form-group">
            <label>🆔 ID del Juego (Mobile Legends)</label>
            <input type="text" class="form-control" id="profGameId" placeholder="Ej: 123456789 (1234)" value="${escapeHtml(currentUser.gameId || '')}">
        </div>
        <div class="form-group">
            <label>📱 Teléfono con WhatsApp</label>
            <input type="tel" class="form-control" id="profTelefono" value="${escapeHtml(currentUser.telefono || '')}">
        </div>
        <div class="form-group">
            <label>🔒 Nueva Contraseña <span style="font-size:0.75rem;color:var(--text-muted);">(opcional — déjalo vacío si no deseas cambiarla)</span></label>
            <input type="password" class="form-control" id="profNewPassword" placeholder="Mínimo 6 caracteres">
        </div>

        <button type="button" class="btn btn-cyan" id="btnReqProfileCode" style="width:100%;margin-bottom:12px;" onclick="requestProfileSecurityCode()">
            🔒 Solicitar Código de Seguridad para Guardar Cambios
        </button>

        <div id="profSecurityStep" style="display:none;padding:14px;border:1px solid rgba(255,184,0,0.35);border-radius:10px;background:rgba(255,184,0,0.05);margin-bottom:14px;">
            <p style="font-size:0.82rem;color:var(--gold);margin-bottom:10px;">
                ✉️ Ingresa el código de seguridad enviado a <strong>${escapeHtml(currentUser.email)}</strong> para confirmar los cambios:
            </p>
            <div class="form-group">
                <input type="text" class="form-control" id="profSecurityCode" maxlength="6" placeholder="Código de 6 dígitos" style="letter-spacing:4px;font-weight:700;text-align:center;font-size:1.1rem;">
            </div>
            <button type="button" class="btn btn-gold" id="btnSaveProfileChanges" style="width:100%;" onclick="submitProfileUpdate()">
                💾 CONFIRMAR Y GUARDAR CAMBIOS
            </button>
        </div>

        <div style="border-top:1px solid rgba(255,255,255,0.1);padding-top:14px;margin-top:8px;text-align:center;">
            <button type="button" class="btn btn-sm btn-danger" onclick="logoutUser()">
                🚪 Cerrar Sesión
            </button>
        </div>
    `;

    modal.classList.add('active');
}

function closeUserProfileModal() {
    const modal = document.getElementById('userProfileModal');
    if (modal) modal.classList.remove('active');
}

function requestProfileSecurityCode() {
    if (!currentUser) return;
    const nombre = document.getElementById('profNombre').value.trim();
    const nick = document.getElementById('profNick').value.trim();
    const rawGameId = (document.getElementById('profGameId')?.value || '').trim();
    const gameId = parseAndNormalizeMLBBId(rawGameId);
    const tel = document.getElementById('profTelefono').value.trim();
    const newPass = (document.getElementById('profNewPassword')?.value || '').trim();

    if (!nombre || !nick || !tel) {
        showToast('Completa nombre, nick del juego y WhatsApp antes de continuar', 'error');
        return;
    }
    if (!gameId) {
        showToast('Ingresa tu ID del Juego válido en formato: 123456789 (1234)', 'error');
        return;
    }
    if (newPass && newPass.length < 6) {
        showToast('La nueva contraseña debe tener al menos 6 caracteres', 'error');
        return;
    }

    const btn = document.getElementById('btnReqProfileCode');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Enviando código al correo...'; }
    showToast('Enviando código de seguridad a tu correo...', 'info');

    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '🔄 Reenviar Código de Seguridad'; }
            if (r && r.success) {
                const step = document.getElementById('profSecurityStep');
                if (step) step.style.display = 'block';
                showToast('Código de seguridad enviado a tu correo ✉️', 'success');
            } else {
                showToast((r && r.message) || 'No se pudo enviar el código', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '🔒 Solicitar Código de Seguridad para Guardar Cambios'; }
            showToast('Error: ' + e.message, 'error');
        })
        .solicitarCodigoSeguridadPerfil(currentUser.email);
}

function submitProfileUpdate() {
    if (!currentUser) return;
    const codigo = document.getElementById('profSecurityCode').value.trim();
    const nombre = document.getElementById('profNombre').value.trim();
    const nick = document.getElementById('profNick').value.trim();
    const rawGameId = (document.getElementById('profGameId')?.value || '').trim();
    const gameId = parseAndNormalizeMLBBId(rawGameId);
    const telefono = document.getElementById('profTelefono').value.trim();
    const nuevoPassword = (document.getElementById('profNewPassword')?.value || '').trim();
    const btn = document.getElementById('btnSaveProfileChanges');

    if (!codigo) {
        showToast('Ingresa el código de seguridad enviado a tu correo', 'error');
        return;
    }
    if (!nombre || !nick || !telefono) {
        showToast('Nombre, nick del juego y teléfono WhatsApp son obligatorios', 'error');
        return;
    }
    if (!gameId) {
        showToast('Ingresa tu ID del Juego válido en formato: 123456789 (1234)', 'error');
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳ Guardando cambios...'; }
    google.script.run
        .withSuccessHandler(r => {
            if (btn) { btn.disabled = false; btn.textContent = '💾 CONFIRMAR Y GUARDAR CAMBIOS'; }
            if (r && r.success && r.user) {
                saveUserSession(r.user);
                closeUserProfileModal();
                showToast('¡Datos de perfil actualizados con éxito!', 'success');
                if (currentSection === 'chat') loadChat();
                if (currentSection === 'torneo') loadTorneoRegistro();
            } else {
                showToast((r && r.message) || 'No se pudieron guardar los cambios', 'error');
            }
        })
        .withFailureHandler(e => {
            if (btn) { btn.disabled = false; btn.textContent = '💾 CONFIRMAR Y GUARDAR CAMBIOS'; }
            showToast('Error: ' + e.message, 'error');
        })
        .actualizarPerfilUsuario(currentUser.email, codigo, nombre, nick, telefono, nuevoPassword, gameId);
}
