# Azur Lane Explorer

**El lanzador oficial para Windows es [iniciar.cmd](iniciar.cmd).** Si ya usas el programa con este archivo, puedes seguir abriéndolo como hasta ahora.

## Instalación en Windows

1. Instala Python 3.12 de 64 bits con el lanzador de Windows `py`.
2. [Descarga el código de la rama principal en ZIP](https://github.com/Danniela94/Azur-Lane-Explorer/archive/refs/heads/main.zip) y descomprímelo en una carpeta donde puedas guardar archivos.
3. Abre esa carpeta, comprueba que ves `iniciar.cmd` y `requirements.txt`, y abre una terminal de PowerShell allí. Ejecuta estos comandos una vez. La instalación de las dependencias requiere conexión a Internet.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## Abrir el programa

Haz doble clic en **iniciar.cmd** o ejecuta `.\iniciar.cmd` desde PowerShell. El lanzador abre el navegador predeterminado y muestra la dirección local en la consola. Déjala abierta mientras usas la aplicación. Si otra copia del proyecto ocupa el puerto 18746, el lanzador elige otro puerto. Abrir el mismo lanzador de nuevo reutiliza su servidor.

Dentro de la colección, pulsa **Seleccionar OBB** y elige tu archivo del juego. Para consultar un OBB local basta con tener el archivo en el PC. ADB solo es necesario para las funciones que consultan el teléfono.

El antiguo lanzador binario v0.1.0 sigue retirado. Para instalar o actualizar, usa el ZIP de la rama principal indicado arriba.

## Biblioteca local y teléfono

La lectura del OBB se realiza directamente sobre el archivo seleccionado. La aplicación recuerda su ubicación en esta instalación. La biblioteca 3D extraída es opcional: si dispones de los índices `hashes-dorm.csv` y `hashes-map.csv` y la carpeta `AssetBundles`, déjalos junto al OBB. También puedes colocar la biblioteca en `biblioteca` dentro del proyecto antes de seleccionar un OBB.

Con un único teléfono autorizado, «Actualizar» consulta por ADB los índices de com.YoStarEN.AzurLane. Si abres un paquete nuevo o cambiado, se guarda en cache sin reemplazar la copia original. Al recargar la página vuelves a los índices de la copia local. El teléfono no se modifica.

## Resultados de las primeras pruebas

| Ruta parcial | Resultado |
|---|---|
| xinzexi_db/res/xinzexi_noshoes | 7 mallas, 21 texturas, 16 materiales y 4 referencias externas |
| xinzexi_db/prefabs/xinzexi_noshoes | 7 SkinnedMeshRenderer sin mallas internas. El prefab referencia otros paquetes |
| 1002/1002_00/model/fbx_char_1002_00_fbx | 6 mallas, con dos niveles de detalle facial. Hay paquetes vecinos de texturas y materiales |
| scenes/coffeeshop/map_coffeeshop_01_scene | 4 mallas combinadas y 366 dependencias. La vista parcial no reconstruye el escenario |
| pillow_01/pre_db_pillow_01 | 1 malla de 318 vértices y 534 triángulos |

El visor usa Three.js y UnityPy. Busca New Jersey o sus identificadores internos xinzexi y 10517. Las primeras tres entradas corresponden al dormitorio (Casual y Bunny) y a Island. Son etiquetas del visor. «Rostro» acerca la cámara y «Encuadrar» recupera la vista completa.

El lector usa el prefab del personaje para buscar los materiales de cada submalla por archivo CAB y objeto. Guarda mapas PNG a resolución original en cache/textures. Reproduce el color base y aproxima iluminación, máscaras y transparencias en WebGL. Las mallas sin vínculos compatibles mantienen colores de inspección. No ejecuta los shaders de Unity. Los archivos indican versión 0.0.0, por lo que se usa 2022.3.0f1 como versión provisional de lectura. Pueden fallar algunos paquetes.

## Animaciones del dormitorio

Abre New Jersey · Casual (150 clips) o New Jersey · Bunny (102 clips). El selector bajo la cámara reproduce el clip elegido. Prueba Hello 01 start en Casual y Dance 01 en Bunny. Las secciones start, loop y end son clips independientes. Mover la barra pausa el clip. Pulsa Reproducir para continuar o cambia la velocidad y el bucle. Esqueleto muestra la jerarquía sobre el modelo. Pose de referencia restaura la postura inicial.

El índice local se reconstruye si cambia la firma de los paquetes de animación. El reproductor utiliza la jerarquía, matrices de enlace y pesos de Unity. Interpola curvas almacenadas por claves, muestras y constantes. Se omiten pistas de otros actores y objetos. Las interacciones se ven sin el mobiliario, la lógica de IK del juego, los efectos físicos adicionales ni la secuencia de expresiones de la escena.

Para verificar el lector con la biblioteca instalada, ejecuta `.venv\Scripts\python.exe test_motion.py` desde esta carpeta con Node.js disponible.

### Expresión facial

La vista Rostro sigue la cara durante la reproducción. En modo automático, «Original» indica un segmento de la línea de tiempo de Unity, con su tiempo inicial, recorte y velocidad. Si hay varias tomas para el mismo fragmento se prioriza la primera disponible. Puedes seleccionar una toma desde el menú. «Asociada» indica que se sincroniza una expresión del banco del personaje por nombre y fase, o un parpadeo de respaldo cuando falta una pista. El modo manual reemplaza la expresión hasta cambiar de clip. No hay sincronización de voz.

### Impresión

Exportar STL pausa la reproducción y captura los vértices visibles después de aplicar la expresión y el esqueleto. El tamaño se refiere a la altura total de la pose en mm. El eje Z apunta hacia arriba. La versión cerrada usa una cuadrícula de hasta 480 celdas en el eje mayor y reconstruye el contorno, con posibles pérdidas de detalle o uniones de partes cercanas. La opción original conserva la superficie sin cerrarla. El archivo se guarda en exports. Comprueba soportes, espesor mínimo, equilibrio y piezas separadas en el laminador.

Para investigar más personajes busca /model/fbx_char_ en Isla o _db/res/ en Dormitorio. Usa la rueda para acercar y el botón derecho para desplazar. El botón Encuadrar ajusta la cámara a las piezas visibles.
