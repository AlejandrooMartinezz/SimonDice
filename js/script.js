/* ============================================================
   SIMON DICE — lógica del juego (JavaScript puro)

   Cómo funciona el juego, en resumen:
   1. El juego guarda una SECUENCIA de colores (al principio vacía).
   2. En cada ronda añade un color aleatorio al final y reproduce
      toda la secuencia (iluminando los pads y sonando su nota).
   3. El jugador debe repetirla pulsando los pads en el mismo orden.
   4. Si acierta toda la secuencia, empieza la siguiente ronda (más larga
      y un poco más rápida). Si falla un solo color, la partida termina.

   Todo el código va dentro de una función que se ejecuta sola (IIFE)
   para no crear variables globales y no interferir con otros juegos
   cuando se integre en el poki.
   ============================================================ */
(function () {
  'use strict'; // Modo estricto: el navegador avisa de errores típicos

  /* ==========================================================
     1. CONSTANTES (valores fijos de configuración)
     ========================================================== */

  // Nombres de los cuatro colores. Coinciden con el atributo data-color del HTML
  const COLORES = ['verde', 'rojo', 'amarillo', 'azul'];

  // Frecuencia (en Hz) de la nota que suena con cada color
  // Son las notas del Simon original: mi4, do4, la3 y mi3
  const FRECUENCIAS = {
    verde: 329.63,
    rojo: 261.63,
    amarillo: 220.0,
    azul: 164.81
  };

  // Teclas del teclado asociadas a cada color
  // Q W / A S reproducen la posición de los pads en pantalla; 1-4 son la alternativa
  const TECLAS = {
    q: 'verde', w: 'rojo', a: 'amarillo', s: 'azul',
    '1': 'verde', '2': 'rojo', '3': 'amarillo', '4': 'azul'
  };

  // Clave con la que se guarda la mejor marca en el navegador (localStorage)
  // Lleva el nombre del juego delante para no pisar datos de otros juegos
  const CLAVE_MEJOR = 'simonDice.mejorMarca';

  // Cuánto dura (ms) la luz y el sonido cuando el jugador pulsa un pad
  const DURACION_PULSACION = 260;

  /* ==========================================================
     2. ESTADO DEL JUEGO (lo que cambia mientras se juega)
     ========================================================== */
  const estado = {
    secuencia: [],        // Colores de la ronda actual, p. ej. ['rojo', 'azul', 'rojo']
    indiceJugador: 0,     // Posición de la secuencia que el jugador debe pulsar ahora
    entradaActiva: false, // true = es el turno del jugador y los pads responden
    superadas: 0,         // Rondas completadas con éxito en la partida actual
    mejor: 0,             // Mejor marca histórica (se guarda en localStorage)
    nuevoRecord: false,   // true si en esta partida se ha batido la marca
    silencio: false,      // true = sonido desactivado
    idPartida: 0,         // Identificador de partida: sirve para cancelar esperas antiguas
    audioCtx: null        // Contexto de audio (se crea la primera vez que hace falta)
  };

  /* ==========================================================
     3. REFERENCIAS AL DOM (elementos de la página que vamos a usar)
     ========================================================== */
  const tablero = document.getElementById('tablero');
  const elRonda = document.getElementById('ronda');
  const elMejor = document.getElementById('mejor');
  const elMensaje = document.getElementById('mensaje');
  const btnEmpezar = document.getElementById('btn-empezar');
  const btnSonido = document.getElementById('btn-sonido');

  // Objeto que relaciona cada color con su botón: pads['rojo'] -> <button data-color="rojo">
  const pads = {};
  tablero.querySelectorAll('.simon-pad').forEach(function (pad) {
    pads[pad.dataset.color] = pad;
  });

  /* ==========================================================
     4. UTILIDADES
     ========================================================== */

  /**
   * esperar(ms)
   * Devuelve una promesa que se cumple pasados "ms" milisegundos
   * Con "await esperar(500)" podemos hacer una pausa dentro de una
   * función async sin bloquear la página (usa setTimeout por debajo)
   */
  function esperar(ms) {
    return new Promise(function (resolver) {
      setTimeout(resolver, ms);
    });
  }

  /**
   * colorAleatorio()
   * Elige uno de los cuatro colores al azar
   * Math.random() da un decimal entre 0 y 1; al multiplicarlo por 4 y
   * redondear hacia abajo (Math.floor) obtenemos un índice de 0 a 3
   */
  function colorAleatorio() {
    return COLORES[Math.floor(Math.random() * COLORES.length)];
  }

  /**
   * mostrarMensaje(texto)
   * Escribe un texto en la zona de mensajes. Al tener aria-live en el HTML,
   * los lectores de pantalla lo leen en voz alta automáticamente.
   */
  function mostrarMensaje(texto) {
    elMensaje.textContent = texto;
  }

  /**
   * actualizarMarcador()
   * Refresca en pantalla el número de ronda (largo de la secuencia)
   * y la mejor marca.
   */
  function actualizarMarcador() {
    elRonda.textContent = estado.secuencia.length;
    elMejor.textContent = estado.mejor;
  }

  /**
   * obtenerVelocidad()
   * Devuelve cuánto dura cada luz y la pausa entre luces según la ronda
   * Cuanto más avanzada la partida, más rápido va la secuencia
   * (igual que en el juego original)
   *   luz   = milisegundos que el pad permanece iluminado
   *   pausa = milisegundos de espera antes del siguiente pad
   */
  function obtenerVelocidad() {
    const ronda = estado.secuencia.length;
    if (ronda <= 5) return { luz: 600, pausa: 250 };
    if (ronda <= 9) return { luz: 450, pausa: 200 };
    if (ronda <= 13) return { luz: 350, pausa: 150 };
    return { luz: 260, pausa: 110 };
  }

  /* ==========================================================
     5. PERSISTENCIA (guardar y leer la mejor marca)
     ========================================================== */

  /**
   * cargarMejor()
   * Lee la mejor marca guardada en localStorage. Va dentro de try/catch
   * porque algunos navegadores bloquean localStorage (modo privado,
   * ajustes de privacidad...) y no queremos que el juego se rompa.
   */
  function cargarMejor() {
    try {
      const guardado = parseInt(localStorage.getItem(CLAVE_MEJOR), 10);
      return isNaN(guardado) ? 0 : guardado;
    } catch (error) {
      return 0;
    }
  }

  /**
   * guardarMejor()
   * Guarda la mejor marca actual. Si el navegador no lo permite,
   * simplemente se ignora el error (el juego sigue funcionando).
   */
  function guardarMejor() {
    try {
      localStorage.setItem(CLAVE_MEJOR, String(estado.mejor));
    } catch (error) {
      /* No hacemos nada: la marca solo vivirá mientras la página esté abierta */
    }
  }

  /* ==========================================================
     6. SONIDO (sintetizado con la Web Audio API, sin ficheros de audio)
     ========================================================== */

  /**
   * obtenerAudioContext()
   * Devuelve el "contexto de audio" del navegador, creándolo la primera vez.
   * Los navegadores solo permiten sonido tras una acción del usuario (un clic,
   * por ejemplo), por eso lo creamos de forma perezosa y, si estaba suspendido,
   * lo reanudamos con resume().
   * Esta funcion se ha generado con ayuda de claude
   */
  function obtenerAudioContext() {
    if (!estado.audioCtx) {
      const ClaseAudio = window.AudioContext || window.webkitAudioContext;
      if (!ClaseAudio) return null; // Navegador sin soporte de audio
      estado.audioCtx = new ClaseAudio();
    }
    if (estado.audioCtx.state === 'suspended') {
      estado.audioCtx.resume();
    }
    return estado.audioCtx;
  }

  /**
   * reproducirTono(color, duracionMs)
   * Hace sonar la nota del color indicado durante "duracionMs" milisegundos.
   * Cómo lo hace:
   *  - Crea un oscilador (genera una onda a la frecuencia de la nota).
   *  - Lo conecta a un nodo de ganancia (volumen) para que el sonido
   *    suba y baje suavemente; sin esto se oirían "clics" al empezar y acabar.
   *  - Lo conecta a los altavoces (ctx.destination) y lo programa para parar.
   * Funcion generado con ayuda de claude
   */
  function reproducirTono(color, duracionMs) {
    if (estado.silencio) return;
    const ctx = obtenerAudioContext();
    if (!ctx) return;

    const ahora = ctx.currentTime;          // Reloj de audio, en segundos
    const duracion = duracionMs / 1000;     // Pasamos de milisegundos a segundos

    const oscilador = ctx.createOscillator();
    oscilador.type = 'triangle';            // Onda suave, parecida al juguete original
    oscilador.frequency.value = FRECUENCIAS[color];

    const volumen = ctx.createGain();
    volumen.gain.setValueAtTime(0.0001, ahora);                          // Empieza casi en silencio
    volumen.gain.exponentialRampToValueAtTime(0.35, ahora + 0.02);       // Sube rápido
    volumen.gain.exponentialRampToValueAtTime(0.0001, ahora + duracion); // Baja hasta el final

    oscilador.connect(volumen);
    volumen.connect(ctx.destination);
    oscilador.start(ahora);
    oscilador.stop(ahora + duracion + 0.02);
  }

  /**
   * reproducirError()
   * Sonido grave y áspero que indica que el jugador ha fallado
   * Funcion generada con claude
   * 
   */
  function reproducirError() {
    if (estado.silencio) return;
    const ctx = obtenerAudioContext();
    if (!ctx) return;

    const ahora = ctx.currentTime;
    const oscilador = ctx.createOscillator();
    oscilador.type = 'sawtooth';
    oscilador.frequency.value = 110;

    const volumen = ctx.createGain();
    volumen.gain.setValueAtTime(0.0001, ahora);
    volumen.gain.exponentialRampToValueAtTime(0.3, ahora + 0.03);
    volumen.gain.exponentialRampToValueAtTime(0.0001, ahora + 0.7);

    oscilador.connect(volumen);
    volumen.connect(ctx.destination);
    oscilador.start(ahora);
    oscilador.stop(ahora + 0.72);
  }

  /* ==========================================================
     7. ILUMINACIÓN DE LOS PADS
     ========================================================== */

  /**
   * iluminarPad(color, duracionMs)
   * Enciende un pad y hace sonar su nota; pasado el tiempo lo apaga.
   * Es una función async: devuelve una promesa que se cumple cuando el pad
   * ya se ha apagado, así que quien la llame puede hacer "await" y continuar
   * justo después.
   * Cómo lo hace: añade la clase CSS "activo" (que cambia el color y añade
   * un brillo) y la quita tras la espera.
   */
  async function iluminarPad(color, duracionMs) {
    pads[color].classList.add('activo');
    reproducirTono(color, duracionMs);
    await esperar(duracionMs);
    pads[color].classList.remove('activo');
  }

  /**
   * bloquearEntrada()
   * Impide que el jugador pulse los pads (por ejemplo, mientras se muestra
   * la secuencia). Actualiza la clase visual y el atributo de accesibilidad
   */
  function bloquearEntrada() {
    estado.entradaActiva = false;
    tablero.classList.add('bloqueado');
    COLORES.forEach(function (color) {
      pads[color].setAttribute('aria-disabled', 'true');
    });
  }

  /**
   * desbloquearEntrada()
   * Permite que el jugador pulse los pads: es su turno
   */
  function desbloquearEntrada() {
    estado.entradaActiva = true;
    tablero.classList.remove('bloqueado');
    COLORES.forEach(function (color) {
      pads[color].setAttribute('aria-disabled', 'false');
    });
  }

  /* ==========================================================
     8. FLUJO DE LA PARTIDA
     ========================================================== */

  /**
   * iniciarJuego()
   * Arranca una partida nueva (o reinicia la que está en curso)
   *  - Incrementa idPartida: cualquier espera pendiente de la partida anterior
   *    comprobará el id, verá que ha cambiado y se cancelará sola
   *  - Vacía la secuencia y los contadores
   *  - Crea el contexto de audio aquí porque este código se ejecuta
   *    tras un clic del usuario (requisito de los navegadores)
   */
  function iniciarJuego() {
    estado.idPartida++;
    estado.secuencia = [];
    estado.indiceJugador = 0;
    estado.superadas = 0;
    estado.nuevoRecord = false;

    tablero.classList.remove('error');
    COLORES.forEach(function (color) {
      pads[color].classList.remove('activo');
    });

    btnEmpezar.textContent = 'Reiniciar';
    obtenerAudioContext();
    siguienteRonda();
  }

  /**
   * siguienteRonda()
   * Añade un color aleatorio al final de la secuencia, actualiza el marcador
   * y reproduce la secuencia completa para que el jugador la memorice
   */
  function siguienteRonda() {
    estado.secuencia.push(colorAleatorio());
    estado.indiceJugador = 0;
    actualizarMarcador();
    reproducirSecuencia();
  }

  /**
   * reproducirSecuencia()
   * Muestra la secuencia: ilumina cada pad en orden con su sonido
   * Cómo lo hace:
   *  - Guarda el id de la partida actual al empezar
   *  - Recorre la secuencia; antes de cada paso comprueba que el id no haya
   *    cambiado (si cambió, el jugador reinició o perdió y hay que parar)
   *  - Al terminar, desbloquea los pads para que el jugador repita
   */
  async function reproducirSecuencia() {
    const id = estado.idPartida;
    bloquearEntrada();
    mostrarMensaje('Memoriza la secuencia…');
    await esperar(700); // Pequeña pausa para que dé tiempo a prepararse

    const velocidad = obtenerVelocidad();
    for (const color of estado.secuencia) {
      if (id !== estado.idPartida) return;
      await iluminarPad(color, velocidad.luz);
      await esperar(velocidad.pausa);
    }

    if (id !== estado.idPartida) return;
    estado.indiceJugador = 0;
    desbloquearEntrada();
    mostrarMensaje('Tu turno: repite la secuencia');
  }

  /**
   * manejarPulsacion(color)
   * Se ejecuta cada vez que el jugador pulsa un pad (con ratón, dedo o teclado)
   * Cómo lo hace:
   *  1. Si no es su turno, no hace nada
   *  2. Ilumina el pad pulsado para dar respuesta inmediata
   *  3. Compara el color pulsado con el que tocaba (secuencia[indiceJugador])
   *     - Si no coincide: fin de partida
   *     - Si coincide: avanza el índice. Si ya ha completado toda la
   *       secuencia, pasa a la siguiente ronda
   */
  function manejarPulsacion(color) {
    if (!estado.entradaActiva) return;

    iluminarPad(color, DURACION_PULSACION); // Sin await: no bloquea la lógica

    const esperado = estado.secuencia[estado.indiceJugador];
    if (color !== esperado) {
      terminarPartida();
      return;
    }

    estado.indiceJugador++;
    if (estado.indiceJugador === estado.secuencia.length) {
      completarRonda();
    }
  }

  /**
   * completarRonda()
   * El jugador ha repetido bien toda la secuencia
   *  - Suma una ronda superada y, si supera la mejor marca, la guarda
   *  - Muestra un mensaje, espera un momento y lanza la siguiente ronda
   *    (comprobando antes que la partida no se haya reiniciado en la espera)
   */
  async function completarRonda() {
    const id = estado.idPartida;
    bloquearEntrada();
    estado.superadas = estado.secuencia.length;

    if (estado.superadas > estado.mejor) {
      estado.mejor = estado.superadas;
      estado.nuevoRecord = true;
      guardarMejor();
      actualizarMarcador();
    }

    mostrarMensaje('¡Correcto!');
    await esperar(900);
    if (id !== estado.idPartida) return;
    siguienteRonda();
  }

  /**
   * terminarPartida()
   * El jugador ha fallado
   *  - Incrementa idPartida para cancelar cualquier espera pendiente
   *  - Bloquea los pads, reproduce el sonido de error y sacude el tablero
   *  - Muestra cuántas rondas superó (y si es récord) y cambia el texto
   *    del botón a "Jugar otra vez"
   */
  function terminarPartida() {
    estado.idPartida++;
    bloquearEntrada();
    reproducirError();

    // Quitamos y volvemos a añadir la clase para que la animación se repita
    tablero.classList.remove('error');
    void tablero.offsetWidth; // Truco: obliga al navegador a "reiniciar" la animación CSS
    tablero.classList.add('error');
    setTimeout(function () {
      tablero.classList.remove('error');
    }, 600);

    const n = estado.superadas;
    let texto = 'Has fallado. Superaste ' + n + (n === 1 ? ' ronda.' : ' rondas.');
    if (estado.nuevoRecord) texto += ' ¡Nueva mejor marca!';
    mostrarMensaje(texto);

    btnEmpezar.textContent = 'Jugar otra vez';
  }

  /* ==========================================================
     9. EVENTOS (conectan la página con las funciones anteriores)
     ========================================================== */

  /**
   * Pulsación con ratón o dedo
   * Usamos "pointerdown" en lugar de "click" porque responde en el momento
   * de tocar (sin esperar a soltar), algo importante en un juego de reflejos
   * preventDefault evita que el navegador dispare también eventos de ratón duplicados
   */
  COLORES.forEach(function (color) {
    pads[color].addEventListener('pointerdown', function (evento) {
      evento.preventDefault();
      manejarPulsacion(color);
    });
  });

  /**
   * Pulsación con teclado.
   *  - Las teclas Q W A S / 1 2 3 4 activan el pad correspondiente
   *  - Si un pad tiene el foco, Intro o Espacio también lo activan
   *  - evento.repeat es true cuando se mantiene la tecla pulsada; lo ignoramos
   *    para que no cuente varias pulsaciones seguidas
   */
  document.addEventListener('keydown', function (evento) {
    if (evento.repeat || evento.ctrlKey || evento.metaKey || evento.altKey) return;

    const tecla = evento.key.toLowerCase();
    const enfocado = document.activeElement;
    const padEnfocado = enfocado && enfocado.classList.contains('simon-pad');

    if (TECLAS[tecla]) {
      evento.preventDefault();
      manejarPulsacion(TECLAS[tecla]);
    } else if (padEnfocado && (tecla === 'enter' || tecla === ' ')) {
      evento.preventDefault();
      manejarPulsacion(enfocado.dataset.color);
    }
  });

  // Botón Empezar / Reiniciar / Jugar otra vez
  btnEmpezar.addEventListener('click', iniciarJuego);

  /**
   * Botón de sonido: alterna entre sonido activado y silenciado y actualiza
   * el texto y el atributo aria-pressed (para lectores de pantalla)
   */
  btnSonido.addEventListener('click', function () {
    estado.silencio = !estado.silencio;
    btnSonido.textContent = estado.silencio ? 'Sonido: no' : 'Sonido: sí';
    btnSonido.setAttribute('aria-pressed', String(!estado.silencio));
  });

  /* ==========================================================
     10. ARRANQUE
     Al cargar la página se lee la mejor marca guardada y se pinta el marcador
     ========================================================== */
  estado.mejor = cargarMejor();
  actualizarMarcador();
})();
