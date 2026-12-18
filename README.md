# Simon dice

Versión web del clásico juego de memoria **Simon dice**, hecha solo con **HTML5, CSS3 y JavaScript puro**. No necesita servidor, instalación ni librerías: basta con abrir `index.html` en cualquier navegador

Creado por: Alejandro Martinez 

# Visualizacion
![alt text](Preview.jpg)

## Cómo se juega

1. Pulsa **Empezar**.
2. El juego ilumina una secuencia de colores y reproduce una nota por cada uno. Memorízala.
3. Cuando aparezca «Tu turno», repite la secuencia pulsando los colores en el mismo orden.
4. Si aciertas, la secuencia crece un color y va un poco más rápida. Si fallas, la partida termina.

Se puede jugar con ratón, con el dedo o con el teclado:

| Color    | Teclas  |
|----------|---------|
| Verde    | `Q` o `1` |
| Rojo     | `W` o `2` |
| Amarillo | `A` o `3` |
| Azul     | `S` o `4` |

Los cuatro pads también se pueden enfocar con `Tab` y activar con `Intro` o `Espacio`.

## Estructura del proyecto

```
simon-dice/
├── index.html        Estructura de la página
├── css/
│   └── style.css     Estilos y animaciones
├── js/
│   └── script.js     Lógica del juego
└── README.md         Esta documentación
```

No hay carpeta de imágenes ni de audio: los colores son CSS y los sonidos se generan con la Web Audio API. Todas las rutas son **relativas**.

## Cómo funciona por dentro

El juego guarda una **secuencia** (lista de colores) y un **índice** que indica qué color debe pulsar el jugador a continuación.

1. `siguienteRonda()` añade un color aleatorio a la secuencia.
2. `reproducirSecuencia()` la muestra y bloquea los pads mientras tanto.
3. El jugador pulsa un pad y `manejarPulsacion()` lo compara con `secuencia[indice]`.
   - Si no coincide, `terminarPartida()`.
   - Si coincide y era el último, `completarRonda()` y vuelta al paso 1.

### Funciones principales (`js/script.js`)

| Función | Qué hace |
|---------|----------|
| `iniciarJuego()` | Reinicia el estado y empieza una partida |
| `siguienteRonda()` | Añade un color y lanza la secuencia |
| `reproducirSecuencia()` | Ilumina los pads en orden (async) |
| `manejarPulsacion(color)` | Valida la pulsación del jugador |
| `completarRonda()` | Suma la ronda, actualiza la mejor marca y avanza |
| `terminarPartida()` | Sonido de error, animación y mensaje final |
| `iluminarPad(color, ms)` | Enciende un pad y su nota durante un tiempo |
| `reproducirTono(color, ms)` | Genera la nota con un oscilador de Web Audio |
| `obtenerVelocidad()` | Devuelve la duración de luz y pausa según la ronda |
| `cargarMejor()` / `guardarMejor()` | Leen y guardan la mejor marca en `localStorage` |

### Detalles de implementación

- **`async/await` + `idPartida`**: la secuencia se muestra con pausas (`await esperar(ms)`). Cada partida tiene un identificador; si el jugador reinicia o pierde mientras hay una espera pendiente, esa espera detecta que el id cambió y se cancela sola.
- **Sonido sin ficheros**: cada color es una nota (mi4, do4, la3, mi3) generada con un oscilador y una envolvente de volumen para evitar «clics». El error usa una onda diente de sierra grave.
- **Dificultad progresiva**: la luz pasa de 600 ms a 260 ms según la ronda (tramos en rondas 5, 9 y 13).
- **Mejor marca**: se guarda en `localStorage` con la clave `simonDice.mejorMarca`. Si el navegador lo bloquea, el juego sigue funcionando.
- **Eventos `pointerdown`** en lugar de `click`, para que la respuesta sea inmediata al tocar.

## Notas para la integración en el Poki

- Todo el código JS está dentro de una función autoejecutable: **no crea variables globales**.
- Todas las clases CSS empiezan por `simon-`, así que no deberían chocar con las de otros juegos. Los estilos de `body` sí afectan a la página entera, por si el Poki carga el juego en la misma página (si se carga en un `<iframe>` no hay problema).
- La clave de `localStorage` lleva el nombre del juego como prefijo.
- Solo hay que copiar la carpeta `simon-dice/` entera y enlazar a `simon-dice/index.html`.

## Accesibilidad

- Los mensajes se anuncian con `aria-live`.
- Los pads tienen `aria-label` y foco visible.
- Se puede jugar solo con teclado.
- Si el sistema tiene activado «reducir movimiento», se desactiva la sacudida de error.

## Posibles mejoras

- Selector de dificultad (velocidad inicial).
- Modo de dos jugadores por turnos.
- Efectos de vibración en móvil (`navigator.vibrate`).
