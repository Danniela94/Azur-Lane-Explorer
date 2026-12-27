# Azur Lane Explorer

En Windows, descarga el paquete AzurLaneExplorer-Windows desde la última ejecución correcta de [Windows en GitHub Actions](https://github.com/Danniela94/Azur-Lane-Explorer/actions/workflows/windows.yml), descomprime la carpeta y abre **AzurLaneExplorer.exe**. Se abrirá una ventana de la aplicación. La primera vez prepara el entorno y las dependencias automáticamente. Necesitas Python 3.12 con el lanzador py y conexión a Internet para esa instalación. Desde **Seleccionar OBB** puedes cargar tu archivo local. Si ya está en ejecución, el lanzador abre la misma instancia. Para reinstalar las dependencias en la carpeta del proyecto usa Python 3.12 y ADB en PATH.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /optimize+ /reference:System.Windows.Forms.dll /out:AzurLaneExplorer.exe Launcher.cs
.\AzurLaneExplorer.exe
```

Al abrir la web, el explorador usa los índices hashes-dorm.csv y hashes-map.csv de D:\compartida\azurlaneobb y los paquetes de su subcarpeta AssetBundles. No necesitas el teléfono para consultar esta copia. El filtro «En el PC» incluye también los paquetes de la caché anterior.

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
