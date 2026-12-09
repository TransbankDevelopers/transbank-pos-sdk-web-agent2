# Transbank SDK Web - Agente Web

Este proyecto es parte del SDK Web para POS Integrado. El agente web es una aplicación que permite la comunicación entre el POS Integrado y el SDK Web. La comunicación la realiza mediante la librería [Sockect.IO](https://socket.io/).

## Agente Web

Es la parte servidor del SDK, tiene una interfaz que permite operar con el POS Integrado. Este agente debe ser instalado en cada caja del comercio que utilice un POS Integrado. El agente abre una conexión mediante el puerto 8090 (**este puerto no se puede cambiar**).

### Orígenes permitidos

El agente solo acepta conexiones desde el mismo equipo (`127.0.0.1:8090` o `localhost:8090`). Los clientes remotos no están soportados.

Las conexiones solo se aceptan si su origen (`Origin`) está en la lista de orígenes permitidos. Las conexiones sin `Origin`, que no vienen de un navegador, se rechazan. Por defecto la lista está vacía y se rechaza toda conexión. Para configurarla:

1. En el menú **Archivo**, selecciona **Editar configuración**. Se crea (si no existe) y se abre el archivo `config.json`.
2. Agrega el origen de tu software de caja, con protocolo, dominio y puerto si corresponde:

```json
{
  "allowedOrigins": ["https://caja.comercio.cl", "http://localhost:3000"]
}
```

3. Guarda el archivo. El cambio se aplica en la siguiente conexión, sin reiniciar el agente.

Las conexiones rechazadas quedan en el log (menú **Archivo** > **Abrir Carpeta de Logs**) con el `Origin` que se debe agregar a la lista.

Al conectar desde el SDK Web, usa `http://localhost:8090` o `http://127.0.0.1:8090`.

### Máximo de conexiones

Por defecto el agente acepta una sola conexión a la vez. Si otro cliente intenta conectarse mientras hay una conexión activa, la conexión se rechaza y el rechazo queda en el log. Al cerrarse una conexión, se puede abrir una nueva. El SDK Web reintenta la conexión rechazada según su configuración de reconexión, así que se conecta si el cupo se libera mientras reintenta.

Si necesitas más conexiones simultáneas, agrega la clave `maxConnections` en el mismo `config.json` (menú **Archivo** > **Editar configuración**):

```json
{
  "allowedOrigins": ["https://caja.comercio.cl"],
  "maxConnections": 2
}
```

El valor debe ser un entero mayor o igual a 1. Si el valor no es válido, el agente usa 1 y deja un warning en el log. El cambio se aplica en la siguiente conexión, sin reiniciar el agente. Bajar el máximo no cierra las conexiones que ya están activas.

## Cliente SDK Web

Es un SDK que permite la comunicación con el agente, es el encargado de mandar las instrucciones que serán procesadas por el agente web. Este SDK debe ser utilizado en el software de caja o cualquier aplicación web que pueda utilizar Javascript. Puedes encontrar más detalles en su respectivo repositorio https://github.com/TransbankDevelopers/transbank-pos-sdk-web-js

## Inicio rápido

En la [sección de releases (versiones)](https://github.com/TransbankDevelopers/transbank-pos-sdk-web-agent2/releases/latest) se incluye en cada versión el ejecutable/instalador. Descargar la última versión y ejecuta el instalador o ejecutable para iniciar el agente web en el computador donde se encuentra el POS Integrado conectado físicamente (USB o conexión serial).

## Documentación

Puedes encontrar toda la documentación de cómo usar este SDK en el sitio https://www.transbankdevelopers.cl.

La documentación relevante para usar este SDK es:

- Documentación general sobre los productos y sus diferencias: [POSIntegrado](https://www.transbankdevelopers.cl/producto/posintegrado)
- Documentación [POSIntegrado](https://www.transbankdevelopers.cl/documentacion/posintegrado).
- Referencia detallada sobre [POSIntegrado](https://www.transbankdevelopers.cl/referencia/posintegrado).

## Desarrollo

En caso de que necesites compilar en un entorno diferente a los disponibles (Mac OS y Windows) o quieras modificar este proyecto, puedes hacer de la siguiente manera.

### Requisitos
- Node 20
- Python 3 (En algunos entornos es necesario para compilar la librería serialport)

### Ejecutar

Antes de hacer cualquier cambio, te recomendamos hacer una prueba nada más clonar el repositorio.

```bash copy
git clone https://github.com/TransbankDevelopers/transbank-pos-sdk-web-agent2.git
cd transbank-pos-sdk-web-agent2

npm install
npm start
```

### Tests

Los tests usan [Vitest](https://vitest.dev/) y están en la carpeta `test`.

```bash copy
npm test
```

Para generar el reporte de cobertura en la carpeta `coverage`:

```bash copy
npm run test:coverage
```

### Empaquetar

Para generar un empaquetado de la aplicación se utiliza [Electron Forge](https://www.electronforge.io/), esto generará un ejecutable o instalador dependiendo de la plataforma donde estés trabajando.

```bash copy
npm run package
```

### Compilar dependencias nativas

En caso de que necesites compilar las dependencias nativas, debes ejecutar lo siguiente:

```bash copy
./node_modules/.bin/electron-rebuild
```

## Información para contribuir

### **Estándares generales**

- Para los commits, seguimos las normas detalladas en [este enlace](https://github.com/angular/angular.js/blob/master/DEVELOPERS.md#commits) 👀
- Usamos inglés para los nombres de ramas y mensajes de commit 💬
- Todas las fusiones a la rama principal se realizan a través de solicitudes de Pull Request(PR) ⬇️
- Puedes emplear tokens como "WIP" en el encabezado de un commit, separados por dos puntos (:), por ejemplo: "WIP: este es un mensaje de commit útil ✅"
- Las ramas de nuevas funcionalidades que no han sido fusionadas, se asume que no están finalizadas ⚠️
- Los nombres de las ramas deben estar en minúsculas y las palabras deben separarse con guiones (-) 🔤
- Los nombres de las ramas deben comenzar con uno de los tokens abreviados definidos. Por ejemplo: feat/tokens-configurations 🌿

### **Short lead tokens**

`WIP` = En progreso.

`feat` = Nuevos features.

`fix` = Corrección de un bug.

`docs` = Cambios solo de documentación.

`style` = Cambios que no afectan el significado del código. (espaciado, formateo de código, comillas faltantes, etc.)

`refactor` = Un cambio en el código que no arregla un bug ni agrega una funcionalidad.

`perf` = Cambio que mejora el rendimiento.

`test` = Agregar test faltantes o los corrige.

`chore` = Cambios en el build o herramientas auxiliares y librerías.

`revert` = Revierte un commit.

`release` = Para liberar una nueva versión.

#### Flujo de trabajo

1. Crea tu rama desde develop.
2. Haz un push de los commits y publica la nueva rama.
3. Abre un Pull Request apuntando tus cambios a develop.
4. Espera a la revisión de los demás integrantes del equipo.
5. Mezcla los cambios solo cuando esté aprobado por mínimo 2 revisores.

### Esquema de flujo
![gitflow](https://wac-cdn.atlassian.com/dam/jcr:cc0b526e-adb7-4d45-874e-9bcea9898b4a/04%20Hotfix%20branches.svg?cdnVersion=1324)

### **Reglas** 📖

1. Todo PR debe incluir test.
2. Todo PR debe cumplir con un mínimo de 80% de coverage para ser aprobado
3. El PR debe tener 2 o más aprobaciones para poder mezclarse.
4. Si un commit revierte un commit anterior deberá comenzar con "revert:" seguido del mensaje del commit anterior.

### **Pull Request**

- Usar un lenguaje imperativo y en tiempo presente: "change" no "changed" ni "changes".
- El título del los PR y mensajes de commit no pueden comenzar con una letra mayúscula.
- No se debe usar punto final en los títulos o descripción de los commits.
- El título del PR debe comenzar con el short lead token definido para la rama, seguido de `:` y una breve descripción del cambio.
- La descripción del PR debe detallar los cambios.
- La descripción del PR debe incluir evidencias de que los test se ejecutan de forma correcta.
- Se pueden usar gif o videos para complementar la descripción o evidenciar el funcionamiento del PR.

## Generar una nueva versión

Para generar una nueva versión, se debe crear un PR (con un título "release: prepare release X.Y.Z" con los valores que correspondan para `X`, `Y` y `Z`). Se debe seguir el estándar [SemVer](https://semver.org/lang/es/) para determinar si se incrementa el valor de `X` (si hay cambios no retrocompatibles), `Y` (para mejoras retrocompatibles) o `Z` (si solo hubo correcciones a bugs).

En ese PR deben incluirse los siguientes cambios:

1. Modificar el archivo `CHANGELOG.md` para incluir una nueva entrada (al comienzo) para `X.Y.Z` que explique en español los cambios.
2. Modificar el archivo `package.json` y modificar la versión.

Luego de obtener aprobación del PR, debe mezclarse a master e inmediatamente generar un release en GitHub con el tag `vX.Y.Z`. En la descripción del release debes poner lo mismo que agregaste al changelog.

Posterior a la liberación debes mezclar la rama release en develop, finalmente realizar un rebase de la rama develop utilizando como base la rama main.