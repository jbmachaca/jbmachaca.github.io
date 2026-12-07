# Enlaces · Johann Machaca

Página tipo Linktree publicada con GitHub Pages: **https://jbmachaca.github.io/**

## Cómo editar
1. Abre la página y pulsa **Admin** (esquina superior derecha).
2. Agrega o edita enlaces, grupos, miniaturas, perfil y redes. Los cambios se ven al instante solo en tu navegador.
3. Pulsa **Guardar** (arriba del editor). Tú ves los cambios al instante; los visitantes en 1 o 2 minutos.

La primera vez, en *Ajustes*, pega una llave (*fine-grained token*) con acceso solo a `jbmachaca.github.io` y permiso **Contents: Read and write**. Se guarda cifrada con tu usuario y clave de admin dentro del repositorio, así que después basta con entrar como admin desde cualquier dispositivo.

## Seguridad, en corto
- La clave de admin no está en el código: se guarda como hash PBKDF2. Quien de verdad puede cambiar la página es quien tenga el token de GitHub.
- Los enlaces de un grupo con PIN se guardan cifrados (AES-256-GCM, llave derivada del PIN). Sin el PIN no se ven en el código.
- Un PIN de 6 dígitos tiene 1 millón de combinaciones: frena a curiosos, pero alguien con conocimientos y tiempo podría probarlas todas fuera de la página. No pongas ahí nada que sea secreto de verdad.

## Archivos
- `data/config.json`: todo el contenido (lo escribe el panel de admin).
- `thumbs/`: miniaturas subidas desde el panel.
- `assets/`: diseño y código (`app.js` vista pública, `admin.js` editor, `crypto.js` cifrado).
- `tools/crear-config.mjs`: genera una configuración inicial desde cero.
