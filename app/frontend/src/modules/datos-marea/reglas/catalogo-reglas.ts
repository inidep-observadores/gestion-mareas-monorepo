// GENERADO por scripts/catalogo-reglas.mjs: no editar.
export interface ReglaNegocio {
  area: string;
  texto: string;
  niveles?: ('error' | 'advertencia')[];
  fuente?: string;
}

export const REGLAS: Record<string, ReglaNegocio> = {
  "BR-ARR-001": {
    "area": "Arrastre",
    "texto": "Profundidades inicial y final entre 0 y 2000 m (se cargan con un decimal).",
    "niveles": [
      "error"
    ]
  },
  "BR-ARR-002": {
    "area": "Arrastre",
    "texto": "Diferencia de profundidad ≥ 50 m y > 60 % de la inicial.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-ARR-003": {
    "area": "Arrastre",
    "texto": "Distancia de arrastre por uno de tres métodos: ruta GPS (ingresada), velocidad promedio × tiempo, o distancia entre posiciones."
  },
  "BR-ARR-004": {
    "area": "Arrastre",
    "texto": "Área barrida = distancia de arrastre × distancia entre alas (la del lance; si no se cargó, la de la red)."
  },
  "BR-ARR-005": {
    "area": "Arrastre",
    "texto": "La red del lance es una de las redes de la marea y del mismo arte que el lance.",
    "niveles": [
      "error"
    ]
  },
  "BR-ARR-006": {
    "area": "Arrastre",
    "texto": "El número de redes se indica solo en el arrastre con tangones, y es obligatorio: 1 o 2 redes.",
    "niveles": [
      "error"
    ]
  },
  "BR-ARR-007": {
    "area": "Arrastre",
    "texto": "Velocidad de arrastre (la informada y la que sale de las posiciones y el tiempo) entre 3 y 6 nudos.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-ARR-008": {
    "area": "Arrastre",
    "texto": "La velocidad informada y la de las posiciones no difieren en más del 20 % de la informada.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-ARR-009": {
    "area": "Arrastre",
    "texto": "El rumbo informado no difiere en más de 30° del que sale de las posiciones inicial y final.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-ARR-010": {
    "area": "Arrastre",
    "texto": "La profundidad del arte no supera la del fondo (la mayor entre inicial y final).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-ARR-011": {
    "area": "Arrastre",
    "texto": "El cable filado no es menor que la profundidad.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAJ-001": {
    "area": "Cajones",
    "texto": "El cajón lleva nombre o número.",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-CAJ-002": {
    "area": "Cajones",
    "texto": "Cubicaje y peso del cajón, si se cargan, son mayores que 0.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAJ-003": {
    "area": "Cajones",
    "texto": "Avisa si el peso supera 1,2 t por m³ de cubicaje.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAJ-004": {
    "area": "Cajones",
    "texto": "La planilla admite hasta 3 cajones medidos por marea.",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-CAJ-005": {
    "area": "Cajones",
    "texto": "El peso del cajón (solo el contenido) es el promedio de los cajones medidos; sin cajones con peso vale el que tenga guardado la marea y, si tampoco hay, avisa la consistencia.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-001": {
    "area": "Calamar",
    "texto": "Cada ejemplar tiene largo de manto, sexo y estadío (el de sexo indeterminado no lleva estadío).",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-002": {
    "area": "Calamar",
    "texto": "Nidamental solo en hembras.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-003": {
    "area": "Calamar",
    "texto": "Hectocotilo solo en machos.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-004": {
    "area": "Calamar",
    "texto": "Porción sin ventosas ≤ largo total del brazo.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-005": {
    "area": "Calamar",
    "texto": "Largo de manto de 50 a 400 mm.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-006": {
    "area": "Calamar",
    "texto": "Peso de 35 a 1200 g.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-007": {
    "area": "Calamar",
    "texto": "La hectocotilización debe ser acorde al estadío: desde el IV, 35 % o más; antes, no más de 45 %.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-008": {
    "area": "Calamar",
    "texto": "Macho desde el IV con hectocotilo; hembra desde el III con nidamental (salvo muestra sin esas medidas).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-009": {
    "area": "Calamar",
    "texto": "150 ejemplares por muestra.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-010": {
    "area": "Calamar",
    "texto": "Peso medido de la muestra igual a la suma, con una tolerancia del 1 % de la suma y no menos de 50 g; sin pesos por ejemplar, tiene que estar el medido.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-011": {
    "area": "Calamar",
    "texto": "Lance con hora de inicio y tiempo de pesca (mayor que cero). El fin no se carga ni se guarda: es el inicio más el tiempo de pesca.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-012": {
    "area": "Calamar",
    "texto": "Toma de la muestra dentro del lance: ni anterior al inicio ni posterior al fin (inicio más tiempo de pesca). En un arrastrero la posterior al fin solo se avisa (se muestrea lo ya virado). Si el lance se corrige después, la lista de muestras y Consistencia lo señalan."
  },
  "BR-CAL-013": {
    "area": "Calamar",
    "texto": "Se registra un lance por día.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-014": {
    "area": "Calamar",
    "texto": "Un día sin pesca no tiene lance y su nota es de la lista.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-015": {
    "area": "Calamar",
    "texto": "Cada día entre zarpada y arribo (sin arribo, hasta el último cargado; nunca después de hoy) tiene lance o día sin pesca.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-016": {
    "area": "Calamar",
    "texto": "Tallas del block dentro del rango de su clasificación (SSS, SS, S, SM, M, L).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-017": {
    "area": "Calamar",
    "texto": "Se esperan 5 blocks muestreados por producto y clasificación en la marea.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-019": {
    "area": "Calamar",
    "texto": "Profundidad de las líneas no mayor que la del fondo.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAL-020": {
    "area": "Calamar",
    "texto": "El ejemplar de sexo indeterminado no lleva estadío (la pantalla oculta el campo).",
    "niveles": [
      "error"
    ]
  },
  "BR-CAL-030": {
    "area": "Calamar",
    "texto": "Arte de pesca del potero, una ficha por marea de poteras: máquinas simples y dobles, poteras por línea, distancia entre poteras y hasta tres tipos de lámpara de cubierta y tres submarinas (cantidad, color y kW). Todo opcional, con números no negativos.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAP-001": {
    "area": "Captura por especie",
    "texto": "Especie obligatoria, del catálogo.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAP-002": {
    "area": "Captura por especie",
    "texto": "Una especie no se repite en el lance. La lista de cada renglón no ofrece las de los demás; si igual se escribe, se avisa al elegirla (en el campo, con el renglón donde ya está) y el mensaje nombra la especie y sus renglones.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAP-003": {
    "area": "Captura por especie",
    "texto": "Un lance con captura debe tener al menos una especie; captura total 0 con especies.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAP-004": {
    "area": "Captura por especie",
    "texto": "La captura de cada especie se calcula según el método elegido: peso total, porcentaje de la captura del lance o peso de muestra."
  },
  "BR-CAP-005": {
    "area": "Captura por especie",
    "texto": "Por % o por muestra sin captura total del lance (o con Σ muestra = 0): no se puede calcular.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAP-006": {
    "area": "Captura por especie",
    "texto": "Σ capturas de las especies = captura total del lance (tolerancia de redondeo).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAP-007": {
    "area": "Captura por especie",
    "texto": "Descarte por especie en kg o en % de su captura; descarte de la especie ≤ su captura.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAP-008": {
    "area": "Captura por especie",
    "texto": "Descarte total (Σ) ≤ captura total.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAP-009": {
    "area": "Captura por especie",
    "texto": "Σ % de las especies cargadas por porcentaje ≤ 100.",
    "niveles": [
      "error"
    ]
  },
  "BR-CAP-010": {
    "area": "Captura por especie",
    "texto": "En palangre el descarte va en kg y se registran piezas por especie."
  },
  "BR-CAP-011": {
    "area": "Captura por especie",
    "texto": "Número de individuos: falta en una especie que lo pide → advertencia; si se carga, entero ≥ 1 (si no, error). Lo piden las especies cuyo código INIDEP empieza con 75 tortugas, 76 aves, 77 mamíferos marinos, 7101 tiburón gris, 710203 tiburón dormilón, 7103 tiburón de hebillas, 7105 lamniformes (escalandrún, zorros, peregrino, sardinero, mako, blanco), 710603 tiburón azul, bacota, Carcharhinus y hocicudos, 710604 martillos, 711001 pez sierra, 7112030401 y 711204 mantas. Cualquier otra especie lo admite si se carga.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-CAP-012": {
    "area": "Captura por especie",
    "texto": "Método de captura y de descarte obligatorios en cada especie (arrastre). En cada marea empiezan sin elegir y el último elegido se propone en adelante.",
    "niveles": [
      "error"
    ]
  },
  "BR-CUB-001": {
    "area": "Cubicador de pozos",
    "texto": "El factor de captura de la marea (kg/m³) es mayor que 0; avisa si supera 1,5 t/m³.",
    "niveles": [
      "error",
      "advertencia"
    ],
    "fuente": "Guía del Cubicador"
  },
  "BR-CUB-002": {
    "area": "Cubicador de pozos",
    "texto": "Cada pieza es de una figura conocida, suma o resta, tiene todas sus medidas numéricas y las dimensiones no son negativas.",
    "niveles": [
      "error"
    ]
  },
  "BR-CUB-003": {
    "area": "Cubicador de pozos",
    "texto": "Un pozo admite hasta 60 piezas y su volumen no es negativo; el cubicaje del pozo sale del volumen dibujado (m³ ×100) y las toneladas de cubicaje × factor.",
    "niveles": [
      "error"
    ]
  },
  "BR-FIC-001": {
    "area": "Ficha del buque",
    "texto": "Todo dato numérico de la ficha (tripulantes, medidas, tonelajes, potencias, capacidades, cajones) es mayor que 0 si se carga.",
    "niveles": [
      "error"
    ]
  },
  "BR-FIC-002": {
    "area": "Ficha del buque",
    "texto": "El tonelaje de registro neto no es mayor que el bruto.",
    "niveles": [
      "error"
    ]
  },
  "BR-FIC-003": {
    "area": "Ficha del buque",
    "texto": "La manga es menor que la eslora (y avisa si el puntal pasa el doble de la manga).",
    "niveles": [
      "error",
      "advertencia"
    ]
  },
  "BR-FIC-004": {
    "area": "Ficha del buque",
    "texto": "Avisa eslora de más de 200 m, más de 200 tripulantes o más de 20 000 HP.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-FIC-005": {
    "area": "Ficha del buque",
    "texto": "Cada valoración del buque (condiciones generales, acceso a la información, trato con oficiales y con la tripulación) va de 1 a 4; la valoración final es el promedio de las cuatro.",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-GEN-003": {
    "area": "Consistencia de la marea",
    "texto": "Controles de la marea completa que no tienen una regla propia: la marea debe tener fecha de fin, etapas, lances y muestras; cada etapa, capitán y al menos un lance; cada lance, captura; cada especie y producto de la marea, registros de producción (salvo en poteras); y el buque, su ficha y los textos del informe final. Solo la falta de etapas es un error; lo demás son advertencias.",
    "niveles": [
      "error",
      "advertencia"
    ]
  },
  "BR-GEN-010": {
    "area": "Carga de datos",
    "texto": "Un campo numérico admite un número o una cuenta (+ − × ÷ y paréntesis), con coma o punto decimal. Lo escrito tiene que poder resolverse en un número que entre en el campo.",
    "niveles": [
      "error"
    ]
  },
  "BR-INS-001": {
    "area": "Instrumental del buque",
    "texto": "El equipo es de un tipo de la lista (ecosonda, sonda de red, sonar, facsímil, correntómetro, corredera Doppler, Inmarsat, VHF, BLU, Navtex, intercomunicador, telefonía satelital, radar, GPS, piloto automático, girocompás, plotter, AIS, barómetro, anemómetro, termómetro).",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-INS-002": {
    "area": "Instrumental del buque",
    "texto": "Lleva marca o modelo; la cantidad es opcional; si se carga, es 1 o más (sin límite superior).",
    "niveles": [
      "error"
    ]
  },
  "BR-INS-003": {
    "area": "Instrumental del buque",
    "texto": "Avisa un equipo igual (mismo tipo, marca y modelo) ya cargado: conviene usar la cantidad.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-001": {
    "area": "Lances",
    "texto": "Número de lance > 0, único en la marea (la numeración es correlativa en toda la marea; se propone el siguiente).",
    "niveles": [
      "error"
    ]
  },
  "BR-LAN-002": {
    "area": "Lances",
    "texto": "Salto en la numeración respecto del lance anterior.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-003": {
    "area": "Lances",
    "texto": "Fecha obligatoria.",
    "niveles": [
      "error"
    ]
  },
  "BR-LAN-004": {
    "area": "Lances",
    "texto": "La fecha de fin se propone igual a la de inicio; si la hora de fin es menor que la de inicio, fecha + 1 (cruce de medianoche). Se propone hasta que el observador la cambia."
  },
  "BR-LAN-005": {
    "area": "Lances",
    "texto": "Inicio igual a fin.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-006": {
    "area": "Lances",
    "texto": "Duración mayor a 12 h.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-007": {
    "area": "Lances",
    "texto": "El inicio no puede ser anterior al fin del lance previo (solapamiento).",
    "niveles": [
      "error"
    ]
  },
  "BR-LAN-008": {
    "area": "Lances",
    "texto": "Latitud entre 30°S y 65°S; longitud en rango operativo (≈ 30°W–70°W).",
    "niveles": [
      "error"
    ]
  },
  "BR-LAN-009": {
    "area": "Lances",
    "texto": "Posición 0,0.",
    "niveles": [
      "error"
    ]
  },
  "BR-LAN-010": {
    "area": "Lances",
    "texto": "Velocidad implícita entre inicio y fin del lance > 15 nudos.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-011": {
    "area": "Lances",
    "texto": "Velocidad implícita entre el fin de un lance y el inicio del siguiente > 15 nudos.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-012": {
    "area": "Lances",
    "texto": "La presión se registra en hPa (mbar) o en mmHg, a elección; 1 hPa equivale a 0,75 mmHg."
  },
  "BR-LAN-013": {
    "area": "Lances",
    "texto": "Rangos esperados del ambiente: aire de −30 a 45 °C, superficie de −2 a 35 °C, fondo de −2 a 30 °C, presión de 900 a 1100 hPa y viento de 0 a 100 nudos.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-014": {
    "area": "Lances",
    "texto": "Cuadrícula estadística (código de área) desde la posición: base = grados lat × 100 + grados lon; + .1/.2/.3/.4 según el cuadrante de minutos (≤30 / >30). Área < 3500 es inválida."
  },
  "BR-LAN-015": {
    "area": "Lances",
    "texto": "El arte es obligatorio y debe ser una de las artes de la marea. En arrastre sale de la red del lance; sin red, se toma la de la marea si tiene una sola.",
    "niveles": [
      "error"
    ]
  },
  "BR-LAN-016": {
    "area": "Lances",
    "texto": "El estado del tiempo se registra en la escala INIDEP (1 a 9) y el estado del mar en la escala Beaufort (0 a 12).",
    "niveles": [
      "error"
    ],
    "fuente": "Manual del Observador"
  },
  "BR-LAN-017": {
    "area": "Lances",
    "texto": "Lance no presenciado por el observador: se carga igual (la numeración es correlativa) y queda marcado con el origen de los datos (registros del buque).",
    "fuente": "Manual del Observador"
  },
  "BR-LAN-018": {
    "area": "Lances",
    "texto": "Viento coherente con el estado del mar: el viento (en nudos) llevado a la escala Beaufort no difiere en más de un grado del estado del mar.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-LAN-019": {
    "area": "Lances",
    "texto": "El lance no termina después del arribo de su etapa ni tiene fecha futura (que la fecha caiga en una etapa es BR-MAR-008, error).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-MAR-000": {
    "area": "Marea y etapas",
    "texto": "La marea importada debe tener sus datos generales.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-001": {
    "area": "Marea y etapas",
    "texto": "Año INIDEP entre 2000 y 2100.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-002": {
    "area": "Marea y etapas",
    "texto": "Número INIDEP > 0; (año, número) único.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-003": {
    "area": "Marea y etapas",
    "texto": "Buque obligatorio.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-004": {
    "area": "Marea y etapas",
    "texto": "Fecha de inicio obligatoria; fin ≥ inicio.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-005": {
    "area": "Marea y etapas",
    "texto": "Etapa: fecha de zarpada obligatoria; arribo ≥ zarpada.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-006": {
    "area": "Marea y etapas",
    "texto": "Las etapas de una marea no se superponen y quedan dentro de inicio–fin de la marea.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-007": {
    "area": "Marea y etapas",
    "texto": "Para cerrar (finalizar) una marea, todas sus etapas deben tener fecha de arribo.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-008": {
    "area": "Marea y etapas",
    "texto": "Lances, muestras y producción con fechas dentro de zarpada–arribo de su etapa.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-009": {
    "area": "Marea y etapas",
    "texto": "La marea tiene al menos un arte de pesca; puede tener varios (p. ej. arrastre de fondo y de media agua en la pesquería austral). No se quita un arte que ya usa algún lance.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-010": {
    "area": "Marea y etapas",
    "texto": "La marea tiene un tipo de arte obligatorio (arrastre, palangre o poteras; por defecto arrastre). Todas sus artes son de ese tipo: no se combinan tipos en una marea. El tipo no se cambia si la marea ya tiene lances.",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-011": {
    "area": "Marea y etapas",
    "texto": "Una etapa con lances o producción no se elimina. Una marea sí se elimina, con todos sus datos (etapas, redes, lances, capturas, muestras, submuestras, producción, ficha, instrumental, pozos e informe); la interfaz advierte que se pierden y pide confirmación (por defecto «Cancelar»).",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-012": {
    "area": "Marea y etapas",
    "texto": "La marea indica si el buque es congelador o fresquero (obligatorio; sin valor propuesto).",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-013": {
    "area": "Marea y etapas",
    "texto": "El peso del cajón guardado en un fresquero (mareas sin cajones medidos) no supera 100 kg; el congelador no lo lleva y se descarta. Ya no se pide en la marea (BR-CAJ-005).",
    "niveles": [
      "error"
    ]
  },
  "BR-MAR-014": {
    "area": "Marea y etapas",
    "texto": "El observador es obligatorio (nombre de quien registra la marea; va al Parte Diario).",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-001": {
    "area": "Muestras",
    "texto": "Especie obligatoria; peso de muestra > 0.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-002": {
    "area": "Muestras",
    "texto": "La muestra pertenece a un lance existente y toma su fecha."
  },
  "BR-MUE-003": {
    "area": "Muestras",
    "texto": "La especie muestreada debe tener captura en ese lance: no se muestrea lo que no se capturó.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-004": {
    "area": "Muestras",
    "texto": "Peso de la muestra ≤ captura de la especie en el lance (en una muestra del descarte, ≤ descarte de la especie; las de producción no se comparan).",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-005": {
    "area": "Muestras",
    "texto": "Primera talla > 0; última ≥ primera; intervalo > 0 (y ≤ 10).",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-006": {
    "area": "Muestras",
    "texto": "Una talla no se repite en la muestra.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-007": {
    "area": "Muestras",
    "texto": "Hay tallas pero no peso de muestra.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-MUE-008": {
    "area": "Muestras",
    "texto": "Peso estimado por relación largo-peso: Σ (ejemplares de la talla × A × talla^B), con A y B por especie y sexo; se propone (botón «Usar»), nunca se completa solo. Solo con el largo habitual de la especie, no con el estándar."
  },
  "BR-MUE-009": {
    "area": "Muestras",
    "texto": "Langostino: machos maduros ≤ machos; hembras maduras + impregnadas ≤ hembras. Las reglas de langostino se aplican solo cuando la especie de la muestra es Pleoticus muelleri (código 5139030101).",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-010": {
    "area": "Muestras",
    "texto": "La muestra con estadío lleva estadíos de 1 a 5 (o la escala propia de la especie), debe estar separada por sexo y no se usa en langostino. Sin estadío, no lleva estadíos.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-011": {
    "area": "Muestras",
    "texto": "Muestra con estadío: los machos y las hembras de cada talla son la suma de sus estadíos.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-012": {
    "area": "Muestras",
    "texto": "En la muestra armada por ejemplares las tallas salen de la submuestra, por lo que no se usa en el descarte ni en langostino.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-013": {
    "area": "Muestras",
    "texto": "Una muestra no se guarda sin ejemplares: con tallas, al menos una con ejemplares; por ejemplares, al menos un ejemplar en la submuestra. La muestra por ejemplares y su submuestra se guardan juntas, en un solo paso.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-014": {
    "area": "Muestras",
    "texto": "Solo en la muestra de langostino se registran, como en el pie de la planilla, el peso de los machos, el de las hembras, el de los ejemplares descartados (estaban en la muestra pero no se midieron: rotos u otro motivo) y cuántos son. Con otra especie no se admiten. En el langostino el peso de la muestra no se carga: es la suma del peso de machos y hembras (sin los descartados), y la pantalla lo calcula.",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-015": {
    "area": "Muestras",
    "texto": "El peso bruto (la caja tal cual: fondo, nylon, agua y producto) es opcional, solo de las muestras de producción, mayor que 0 y no menor que el peso neto (el de la muestra).",
    "niveles": [
      "error"
    ]
  },
  "BR-MUE-016": {
    "area": "Muestras",
    "texto": "La muestra de producción indica el producto de la marea al que corresponde (de su misma especie) y, si el producto tiene categorías (langostino entero o colita), la categoría; las demás muestras no llevan producto ni categoría. Un producto con muestras no cambia de especie/producto ni se quita.",
    "niveles": [
      "error"
    ]
  },
  "BR-PAL-001": {
    "area": "Palangre",
    "texto": "Profundidades de filado y virado entre 50 y 5000 m.",
    "niveles": [
      "error"
    ]
  },
  "BR-PAL-002": {
    "area": "Palangre",
    "texto": "Fin de filado > inicio de filado; virado empieza y termina después del filado (fecha y hora completas).",
    "niveles": [
      "error"
    ]
  },
  "BR-PAL-003": {
    "area": "Palangre",
    "texto": "El filado no empieza antes de que termine el filado del lance anterior: no se filan dos líneas a la vez, aunque puede haber varias en el agua.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PAL-004": {
    "area": "Palangre",
    "texto": "Tiempo de reposo (fin de filado → inicio de virado) nulo, negativo o > 72 h.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PAL-005": {
    "area": "Palangre",
    "texto": "Anzuelos totales > 0 (esfuerzo, CPUE).",
    "niveles": [
      "error"
    ]
  },
  "BR-PAL-006": {
    "area": "Palangre",
    "texto": "Anzuelos con carnada + sin carnada = total.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PAL-007": {
    "area": "Palangre",
    "texto": "Se registran hasta 10 especies por lance."
  },
  "BR-PAL-008": {
    "area": "Palangre",
    "texto": "Posición de referencia para informes y cuadrícula = fin de virado; en el mapa, calado y virado como dos trazos."
  },
  "BR-PAL-009": {
    "area": "Palangre",
    "texto": "Filado o virado de más de 20 millas entre sus posiciones, o a más de 12 nudos implícitos.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PAL-010": {
    "area": "Palangre",
    "texto": "Las puntas de la línea al virar están a no más de 5 millas de las del filado, en el mismo sentido o en el contrario.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PAL-011": {
    "area": "Palangre",
    "texto": "Velocidad implícita entre el fin del filado anterior y el inicio de este > 15 nudos.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PLG-001": {
    "area": "Palangres de la marea",
    "texto": "El palangre tiene nombre, único en la marea.",
    "niveles": [
      "error"
    ]
  },
  "BR-PLG-002": {
    "area": "Palangres de la marea",
    "texto": "El lance elige uno de los palangres de la marea.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PLG-003": {
    "area": "Palangres de la marea",
    "texto": "Un palangre usado en algún lance no se elimina.",
    "niveles": [
      "error"
    ]
  },
  "BR-PLG-004": {
    "area": "Palangres de la marea",
    "texto": "El largo calado coincide con tramos × largo del tramo.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-POZ-001": {
    "area": "Plano de pozo",
    "texto": "El pozo lleva su geometría: el nombre de la sección o compartimento («Corralito Proa», «Pozo Babor»).",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-POZ-002": {
    "area": "Plano de pozo",
    "texto": "Cubicaje, toneladas y cajones del pozo, si se cargan, son mayores que 0.",
    "niveles": [
      "error"
    ]
  },
  "BR-POZ-003": {
    "area": "Plano de pozo",
    "texto": "Avisa si las toneladas del pozo superan su cubicaje (más de 1,2 t por m³).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-POZ-004": {
    "area": "Plano de pozo",
    "texto": "La planilla admite hasta 4 pozos por marea.",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-POZ-005": {
    "area": "Plano de pozo",
    "texto": "Cada pozo tiene a lo sumo un croquis: una imagen PNG o JPG (se reconoce por su contenido) de hasta 5 MB, o la captura que la app genera de su dibujo 3D. Imagen y dibujo se excluyen.",
    "niveles": [
      "error"
    ]
  },
  "BR-POZ-006": {
    "area": "Plano de pozo",
    "texto": "Cajones que equivalen a un pozo = cubicaje del pozo / cubicaje promedio de los cajones medidos; sin cajones con cubicaje se escriben a mano."
  },
  "BR-PRO-001": {
    "area": "Producción",
    "texto": "Fecha, etapa, combinación especie + producto de la marea y kg obligatorios; kg > 0; factor de conversión de la combinación ≥ 0 (también el factor del buque, opcional, para la planilla de merluza).",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-002": {
    "area": "Producción",
    "texto": "Combinación con producto ENTERO: factor de conversión = 1 (se propone)."
  },
  "BR-PRO-003": {
    "area": "Producción",
    "texto": "Factor > 10 o más de 100 000 kg.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-PRO-004": {
    "area": "Producción",
    "texto": "No puede haber dos registros con igual fecha, lance (o ambos sin lance), especie, producto y categoría. El factor no distingue: un producto con dos factores (BR-PRO-017) no admite la misma categoría una vez en cada uno.",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-005": {
    "area": "Producción",
    "texto": "Balance diario por especie: lo producido, llevado a peso vivo con el factor de conversión, no debe superar lo disponible (captura menos descarte, más remanente) en más de un 5 %.",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-006": {
    "area": "Producción",
    "texto": "En palangre la captura del día se computa por la fecha de virado; en BR-PRO-011, la producción de un lance va desde esa fecha hasta el día siguiente al fin del virado."
  },
  "BR-PRO-007": {
    "area": "Producción",
    "texto": "La producción se registra contra las combinaciones especie + producto configuradas en la marea (cada especie y producto, una sola vez por marea, con una fila más por cada cambio de factor). Los productos predeterminados no se borran; los que agrega el observador, sí, mientras no se usen. No se quita una combinación que ya tiene registros.",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-008": {
    "area": "Producción",
    "texto": "En langostino la categoría es obligatoria y depende del producto: ENTERO, L1 a L6; COLITA o COLA, CM, CR, C1 o C2. Los demás productos de langostino no llevan categoría.",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-009": {
    "area": "Producción",
    "texto": "Langostino: la producción se carga en cajas enteras (> 0) de 2 kg (convención de la flota) y el peso se calcula (cajas × 2 kg). En las demás especies se carga el peso.",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-010": {
    "area": "Producción",
    "texto": "La producción puede ser de un lance de la marea o, sin lance, la del día; ambas formas se admiten. Si se borra el lance, queda la producción del día. El balance diario suma por fecha del registro."
  },
  "BR-PRO-011": {
    "area": "Producción",
    "texto": "Con lance, la fecha de producción no es anterior a la del lance y puede ser, como mucho, la del día siguiente (lo pescado a última hora se elabora al otro día).",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-012": {
    "area": "Producción",
    "texto": "Remanente: lo que un día queda sin procesar pasa al siguiente y se elabora primero. Disponible del día = captura neta + remanente de ayer; Solo es remanente lo que el observador declara (kg de peso vivo que ve en la planta); sin declaración vale 0. Lo que falta elaborar y no se declara es una diferencia de estimación (sobreestimación de la captura, subestimación del descarte o producción subdeclarada): no pasa al día siguiente y el informe de consistencia la informa aparte. Declarado mayor que lo que las cuentas dejan sin elaborar (más del 5 %): advertencia; mayor que lo disponible: error.",
    "niveles": [
      "error",
      "advertencia"
    ]
  },
  "BR-PRO-013": {
    "area": "Producción",
    "texto": "El pescado no espera más de un día: si el remanente de ayer no se terminó de procesar hoy es advertencia, y si sigue sin procesarse al día siguiente (aunque no haya captura) es error.",
    "niveles": [
      "advertencia",
      "error"
    ]
  },
  "BR-PRO-014": {
    "area": "Producción",
    "texto": "En palangre el balance es acumulado: captura, por fecha de virado, menos producción en peso vivo. Se avisa el último día si el total no cierra dentro del 5 %: elaborado de más es error; de menos, advertencia.",
    "niveles": [
      "error",
      "advertencia"
    ]
  },
  "BR-PRO-015": {
    "area": "Producción",
    "texto": "Merluza negra (tronco y cabezas): además de los kilos se registran bolsas y piezas. El tronco admite categorías 0 a 8 por peso de la pieza (6, 6, 4, 3, 2, 2, 1, 1 y 1 piezas por bolsa); las piezas se proponen y se pueden corregir. Las cabezas no llevan categoría. La categoría puede faltar (datos importados).",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-016": {
    "area": "Producción",
    "texto": "Categorías: el observador configura las de cada especie y producto de la marea; con alguna cargada, el registro (y la muestra de producción) lleva una de la lista; sin ninguna, es texto libre. Comparten categorías todos los factores de un producto; renombrar una pasa a sus registros y muestras, y no se quita una usada. No se configuran las fijas: langostino entero y colita (BR-PRO-008), tronco y cabezas de merluza negra (BR-PRO-015).",
    "niveles": [
      "error"
    ]
  },
  "BR-PRO-017": {
    "area": "Producción",
    "texto": "Cambio de factor durante la marea: «Nuevo factor» deja el producto con los dos (el factor no depende de la categoría). Lo cargado conserva el anterior, que queda en desuso pero se puede elegir para lo atrasado; si se indica una fecha, los registros desde ese día pasan al nuevo. Volver a un factor anterior lo reactiva. Editar el factor, en cambio, corrige toda la marea."
  },
  "BR-PRO-018": {
    "area": "Producción",
    "texto": "Cargar por producto (preferencia, apagada de entrada): al continuar un alta se mantienen producto y categoría, la fecha avanza un día y el lance queda sin elegir. No cambia ninguna validación (el duplicado sigue siendo error, BR-PRO-004)."
  },
  "BR-RED-001": {
    "area": "Redes",
    "texto": "La red tiene nombre.",
    "niveles": [
      "error"
    ]
  },
  "BR-RED-002": {
    "area": "Redes",
    "texto": "El nombre es único en la marea (sin distinguir mayúsculas, tildes ni espacios de más).",
    "niveles": [
      "error"
    ]
  },
  "BR-RED-003": {
    "area": "Redes",
    "texto": "El arte de la red es una de las artes de la marea; no se quita de la marea un arte con redes, ni se cambia el arte de una red usada en lances de otro arte.",
    "niveles": [
      "error"
    ]
  },
  "BR-RED-004": {
    "area": "Redes",
    "texto": "La malla de sobrecopo va solo si la red tiene sobrecopo.",
    "niveles": [
      "error"
    ]
  },
  "BR-RED-005": {
    "area": "Redes",
    "texto": "La distancia entre portones es mayor que entre alas (avisa si no lo es).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-RED-006": {
    "area": "Redes",
    "texto": "Una red usada en algún lance no se elimina; modificarla cambia los datos de todos esos lances.",
    "niveles": [
      "error"
    ]
  },
  "BR-RED-007": {
    "area": "Redes",
    "texto": "Las medidas de la planilla de artes (hilos, números de mallas, mallas de cada sección, pesos, áreas, cantidades, largos) son mayores que 0 si se cargan.",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-RED-008": {
    "area": "Redes",
    "texto": "La malla del calcetín va solo si la red tiene calcetín, y el nombre del dispositivo solo si tiene dispositivo de selectividad.",
    "niveles": [
      "error"
    ]
  },
  "BR-RED-009": {
    "area": "Redes",
    "texto": "El tipo de red es media agua, fondo, semipelágica u otro.",
    "niveles": [
      "error"
    ],
    "fuente": "Planilla de merluza"
  },
  "BR-SUB-001": {
    "area": "Submuestras biológicas",
    "texto": "Número de ejemplar único en la muestra.",
    "niveles": [
      "error"
    ]
  },
  "BR-SUB-002": {
    "area": "Submuestras biológicas",
    "texto": "La submuestra cuelga de una muestra estándar (no de descarte) del mismo lance y especie.",
    "niveles": [
      "error"
    ]
  },
  "BR-SUB-003": {
    "area": "Submuestras biológicas",
    "texto": "Σ pesos individuales ≤ peso de la muestra padre (+ 50 g de tolerancia).",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-004": {
    "area": "Submuestras biológicas",
    "texto": "Largo estándar ≤ largo total.",
    "niveles": [
      "error"
    ]
  },
  "BR-SUB-005": {
    "area": "Submuestras biológicas",
    "texto": "El largo total del ejemplar debe estar dentro de las tallas de la muestra: desde la mínima hasta el final de la clase de la máxima.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-006": {
    "area": "Submuestras biológicas",
    "texto": "Peso sin largo. El largo sin peso es habitual (a bordo no siempre se puede pesar, Manual del Observador) y no se avisa.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-007": {
    "area": "Submuestras biológicas",
    "texto": "Sexo en {1 macho, 2 hembra, 3 indeterminado}; estadío de 1 al máximo de la escala de la especie (1 a 5, como en la muestra con estadío).",
    "niveles": [
      "error"
    ]
  },
  "BR-SUB-008": {
    "area": "Submuestras biológicas",
    "texto": "Contenido gástrico: cada grupo una vez por ejemplar, del catálogo, y Σ porcentajes de los grupos ≤ 100.",
    "niveles": [
      "error"
    ]
  },
  "BR-SUB-009": {
    "area": "Submuestras biológicas",
    "texto": "Proporción submuestra/muestra: por talla y sexo de la muestra, ⌈ejemplares / 5⌉ en la submuestra (el primero de cada cinco). Cada ejemplar va a la clase de la muestra en que cae su largo; sin sexo en la muestra, todo es indeterminado. Se controla sobre lo cargado, que se carga en el orden en que aparecen. En langostino no se hace submuestra, así que no se aplica.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-010": {
    "area": "Submuestras biológicas",
    "texto": "La repleción gástrica debe ser 0 (vacío), 1 (menos de 1/4), 2 (hasta la mitad), 3 (lleno) o 9 (regurgitado). En el calamar la escala es 0 (vacío), 1 (medio lleno), 2 (lleno) o 3 (muy lleno y dilatado).",
    "niveles": [
      "error"
    ],
    "fuente": "Manual del Observador 7.3.3"
  },
  "BR-SUB-011": {
    "area": "Submuestras biológicas",
    "texto": "Estómago vacío (repleción 0) con contenido.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-012": {
    "area": "Submuestras biológicas",
    "texto": "El peso del ejemplar no debe apartarse más de un 30 % del que da la relación largo-peso de la especie. Solo se controla si la especie tiene relación y se midió con su largo habitual.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-013": {
    "area": "Submuestras biológicas",
    "texto": "Más ejemplares de una talla y sexo en la submuestra que en la muestra.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-014": {
    "area": "Submuestras biológicas",
    "texto": "En la muestra armada por ejemplares, cada uno debe tener el largo con que se arma la muestra (total o estándar).",
    "niveles": [
      "error"
    ]
  },
  "BR-SUB-015": {
    "area": "Submuestras biológicas",
    "texto": "Muestra por ejemplares separada por sexo: un ejemplar sin sexo cuenta como indeterminado.",
    "niveles": [
      "advertencia"
    ]
  },
  "BR-SUB-016": {
    "area": "Submuestras biológicas",
    "texto": "Muestra por ejemplares con estadío: cada macho y hembra tiene su estadío.",
    "niveles": [
      "error"
    ]
  },
  "CM-PAL-001": {
    "area": "Controles de SIGMA",
    "texto": "El filado de un lance no debería empezar antes de que termine el virado del anterior.",
    "niveles": [
      "advertencia"
    ]
  },
  "CM-TRK-001": {
    "area": "Controles de SIGMA",
    "texto": "La posición de inicio o de fin del lance debe poder alcanzarse desde el recorrido satelital del buque: navegando a 11 nudos desde los puntos de hasta 2 horas antes o después, no deben faltar más de 10 millas.",
    "niveles": [
      "advertencia"
    ]
  },
  "CM-TRK-002": {
    "area": "Controles de SIGMA",
    "texto": "Sin puntos del recorrido satelital a menos de 2 horas, la posición del lance no se puede controlar.",
    "niveles": [
      "advertencia"
    ]
  }
};
