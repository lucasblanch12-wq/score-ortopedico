/**
 * Base de datos de scores ortopédicos — Google Forms + Sheets
 *
 * Qué hace:
 *  - Crea una planilla única ("base de datos") y un formulario por cada score de SCORES.
 *  - Todos los formularios vuelcan sus respuestas crudas a la misma planilla (una pestaña por score).
 *  - Al recibir cada respuesta, calcula el puntaje y lo agrega a la pestaña "Resultados"
 *    (formato largo: una fila por subescala), lista para filtrar, graficar o exportar.
 *
 * Uso:
 *  1. Ejecutar instalar() una vez (pide permisos de Google).
 *  2. Para agregar un score nuevo: sumar su definición al array SCORES y volver a ejecutar instalar().
 *     Solo se crean los formularios que falten.
 *  3. Si se corrige una fórmula: ejecutar reprocesarTodo() para recalcular "Resultados".
 */

const NOMBRE_PLANILLA = 'Base de datos - Scores ortopédicos';
const HOJA_RESULTADOS = 'Resultados';
const HOJA_INDICE = 'Índice de formularios';
const ENCABEZADOS_RESULTADOS = [
  'ID respuesta', 'Fecha de carga', 'Score', 'Código paciente', 'Fecha evaluación',
  'Lado', 'Instancia', 'Meses postop', 'Evaluador / centro',
  'Subescala', 'Puntaje', 'Interpretación', 'Respuestas (detalle)'
];

/* ───────────────────────── Campos comunes a todos los formularios ───────────────────────── */

const CAMPOS_COMUNES = [
  { id: 'paciente', texto: 'Código de paciente', tipo: 'texto',
    ayuda: 'Usar N° de historia clínica o código del estudio. NO escribir nombre ni apellido.' },
  { id: 'fecha', texto: 'Fecha de evaluación', tipo: 'fecha' },
  { id: 'lado', texto: 'Rodilla evaluada', opciones: [['Derecha', 'D'], ['Izquierda', 'I']] },
  { id: 'instancia', texto: 'Instancia', opciones: [
    ['Preoperatorio', 'Preop'], ['Postoperatorio', 'Postop'], ['Sin cirugía / seguimiento', 'Seguimiento']] },
  { id: 'meses', texto: 'Meses de postoperatorio (si corresponde)', tipo: 'numero', min: 0, max: 600, opcional: true },
  { id: 'evaluador', texto: 'Evaluador / centro', tipo: 'texto', opcional: true }
];

/* ───────────────────────── Escalas de respuesta reutilizables (KOOS) ───────────────────────── */

const FRECUENCIA = [['Nunca', 0], ['Rara vez', 1], ['A veces', 2], ['A menudo', 3], ['Siempre', 4]];
const FRECUENCIA_INV = [['Siempre', 0], ['A menudo', 1], ['A veces', 2], ['Rara vez', 3], ['Nunca', 4]];
const INTENSIDAD = [['Ninguno', 0], ['Leve', 1], ['Moderado', 2], ['Severo', 3], ['Extremo', 4]];
const INTENSIDAD_F = [['Ninguna', 0], ['Leve', 1], ['Moderada', 2], ['Severa', 3], ['Extrema', 4]];
const PERIODICIDAD = [['Nunca', 0], ['Mensualmente', 1], ['Semanalmente', 2], ['Diariamente', 3], ['Siempre', 4]];
const GRADO = [['Nada', 0], ['Levemente', 1], ['Moderadamente', 2], ['Severamente', 3], ['Totalmente', 4]];
const GRADO_EXT = [['Nada', 0], ['Levemente', 1], ['Moderadamente', 2], ['Severamente', 3], ['Extremadamente', 4]];

function itemsKoos_(lista, opciones) {
  return lista.map(([id, texto]) => ({ id, texto, opciones }));
}

/* ───────────────────────── Definición de los scores ───────────────────────── */
// Cada score: id, nombre, descripcion, secciones[{titulo, descripcion, items[]}], calcular(r)
// Ítem: {id, texto, opciones:[[etiqueta, valor]]} | {id, texto, tipo:'numero', min, max} | {..., opcional:true}
// calcular(r) recibe {idItem: valor} y devuelve [{subescala, puntaje, interpretacion}]

const SCORES = [
  /* ── KOOS ── */
  {
    id: 'koos',
    nombre: 'KOOS - Knee injury and Osteoarthritis Outcome Score',
    descripcion: 'Cuestionario para el paciente. Responder pensando en la rodilla evaluada durante la ÚLTIMA SEMANA.',
    secciones: [
      { id: 'sintomas', titulo: 'Síntomas', items: [].concat(
        itemsKoos_([['S1', '¿Tiene hinchazón en la rodilla?'],
                    ['S2', '¿Siente crujidos, chasquidos u otro tipo de ruido al mover la rodilla?'],
                    ['S3', '¿Se le traba o bloquea la rodilla al moverla?']], FRECUENCIA),
        itemsKoos_([['S4', '¿Puede estirar la rodilla completamente?'],
                    ['S5', '¿Puede doblar la rodilla completamente?']], FRECUENCIA_INV),
        itemsKoos_([['S6', '¿Cuánta rigidez siente en la rodilla al despertarse por la mañana?'],
                    ['S7', '¿Cuánta rigidez siente al final del día, después de estar sentado, acostado o descansando?']], INTENSIDAD_F)) },
      { id: 'dolor', titulo: 'Dolor', items: [].concat(
        itemsKoos_([['P1', '¿Con qué frecuencia tiene dolor de rodilla?']], PERIODICIDAD),
        itemsKoos_([['P2', 'Dolor al girar o pivotar sobre la rodilla'],
                    ['P3', 'Dolor al estirar la rodilla completamente'],
                    ['P4', 'Dolor al doblar la rodilla completamente'],
                    ['P5', 'Dolor al caminar sobre superficie plana'],
                    ['P6', 'Dolor al subir o bajar escaleras'],
                    ['P7', 'Dolor por la noche en la cama'],
                    ['P8', 'Dolor estando sentado o acostado'],
                    ['P9', 'Dolor estando de pie']], INTENSIDAD)) },
      { id: 'avd', titulo: 'Actividades de la vida diaria', descripcion: 'Grado de dificultad en la última semana para:',
        items: itemsKoos_([
          ['A1', 'Bajar escaleras'], ['A2', 'Subir escaleras'], ['A3', 'Levantarse estando sentado'],
          ['A4', 'Estar de pie'], ['A5', 'Agacharse o recoger un objeto del suelo'],
          ['A6', 'Caminar sobre superficie plana'], ['A7', 'Subir o bajar del auto'], ['A8', 'Ir de compras'],
          ['A9', 'Ponerse las medias'], ['A10', 'Levantarse de la cama'], ['A11', 'Quitarse las medias'],
          ['A12', 'Estar acostado en la cama (darse vuelta, mantener la posición de la rodilla)'],
          ['A13', 'Entrar o salir de la bañera / ducha'], ['A14', 'Estar sentado'],
          ['A15', 'Sentarse y levantarse del inodoro'],
          ['A16', 'Tareas domésticas pesadas (mover cajas, limpiar pisos, etc.)'],
          ['A17', 'Tareas domésticas livianas (cocinar, sacar el polvo, etc.)']], INTENSIDAD_F) },
      { id: 'deporte', titulo: 'Deporte y recreación', descripcion: 'Grado de dificultad en la última semana para:',
        items: itemsKoos_([
          ['SP1', 'Ponerse en cuclillas'], ['SP2', 'Correr'], ['SP3', 'Saltar'],
          ['SP4', 'Girar o pivotar sobre la rodilla lesionada'], ['SP5', 'Arrodillarse']], INTENSIDAD_F) },
      { id: 'calidad_vida', titulo: 'Calidad de vida', items: [].concat(
        itemsKoos_([['Q1', '¿Con qué frecuencia es consciente de su problema de rodilla?']], PERIODICIDAD),
        itemsKoos_([['Q2', '¿Modificó su estilo de vida para evitar actividades que puedan dañar su rodilla?']], GRADO),
        itemsKoos_([['Q3', '¿Cuánto le preocupa la falta de confianza en su rodilla?']], GRADO_EXT),
        itemsKoos_([['Q4', 'En general, ¿cuánta dificultad tiene con su rodilla?']], INTENSIDAD_F)) }
    ],
    calcular(r, def) {
      // 100 - (media × 25). 0 = peor, 100 = mejor. Con 1-2 ítems faltantes se usa la media; con más, no se calcula.
      return def.secciones.map(sec => {
        const vals = sec.items.map(it => r[it.id]).filter(v => typeof v === 'number');
        const faltan = sec.items.length - vals.length;
        if (!vals.length || faltan > 2) return { subescala: sec.titulo, puntaje: '', interpretacion: 'No calculable (faltan ítems)' };
        const media = vals.reduce((a, b) => a + b, 0) / vals.length;
        return { subescala: sec.titulo, puntaje: redondear_(100 - media * 25, 1), interpretacion: '' };
      });
    }
  },

  /* ── Lysholm ── */
  {
    id: 'lysholm',
    nombre: 'Lysholm Knee Scoring Scale',
    descripcion: 'Escala de Lysholm (Tegner y Lysholm, 1985). Puntaje 0-100.',
    secciones: [{ titulo: 'Lysholm', items: [
      { id: 'cojera', texto: 'Cojera', opciones: [['Ninguna', 5], ['Leve o periódica', 3], ['Severa y constante', 0]] },
      { id: 'apoyo', texto: 'Apoyo', opciones: [['Ninguno', 5], ['Bastón o muleta', 2], ['Imposible cargar peso', 0]] },
      { id: 'bloqueo', texto: 'Bloqueo', opciones: [['Sin bloqueo ni sensación de enganche', 15], ['Sensación de enganche sin bloqueo', 10],
        ['Bloqueo ocasional', 6], ['Bloqueo frecuente', 2], ['Rodilla bloqueada al examen', 0]] },
      { id: 'inestabilidad', texto: 'Inestabilidad', opciones: [['Nunca cede', 25], ['Rara vez, durante deporte u otro esfuerzo intenso', 20],
        ['Frecuentemente durante deporte u otro esfuerzo intenso', 15], ['Ocasionalmente en actividades diarias', 10],
        ['A menudo en actividades diarias', 5], ['En cada paso', 0]] },
      { id: 'dolor', texto: 'Dolor', opciones: [['Ninguno', 25], ['Inconstante y leve durante esfuerzo intenso', 20],
        ['Marcado durante esfuerzo intenso', 15], ['Marcado al caminar más de 2 km o después', 10],
        ['Marcado al caminar menos de 2 km o después', 5], ['Constante', 0]] },
      { id: 'tumefaccion', texto: 'Tumefacción', opciones: [['Ninguna', 10], ['Con esfuerzo intenso', 6], ['Con esfuerzo común', 2], ['Constante', 0]] },
      { id: 'escaleras', texto: 'Subir escaleras', opciones: [['Sin problemas', 10], ['Levemente limitado', 6], ['Escalón por escalón', 2], ['Imposible', 0]] },
      { id: 'cuclillas', texto: 'Ponerse en cuclillas', opciones: [['Sin problemas', 5], ['Levemente limitado', 4], ['No más allá de 90°', 2], ['Imposible', 0]] }
    ] }],
    calcular(r) {
      const total = sumar_(r, ['cojera', 'apoyo', 'bloqueo', 'inestabilidad', 'dolor', 'tumefaccion', 'escaleras', 'cuclillas']);
      return [{ subescala: 'Total', puntaje: total, interpretacion: interpretar_(total, [[95, 'Excelente'], [84, 'Bueno'], [65, 'Regular'], [0, 'Malo']]) }];
    }
  },

  /* ── Tegner ── */
  {
    id: 'tegner',
    nombre: 'Tegner Activity Scale',
    descripcion: 'Nivel de actividad (0-10). Registrar el nivel previo a la lesión y el actual.',
    secciones: [{ titulo: 'Tegner', items: [
      { id: 'previo', texto: 'Nivel de actividad PREVIO a la lesión', opciones: nivelesTegner_(), opcional: true },
      { id: 'actual', texto: 'Nivel de actividad ACTUAL', opciones: nivelesTegner_() }
    ] }],
    calcular(r) {
      const out = [{ subescala: 'Actual', puntaje: r.actual, interpretacion: '' }];
      if (typeof r.previo === 'number') out.push({ subescala: 'Previo a la lesión', puntaje: r.previo, interpretacion: '' });
      return out;
    }
  },

  /* ── SANTI AMI ── */
  {
    id: 'santi_ami',
    nombre: 'Clasificación clínica SANTI - Inhibición muscular artrogénica (AMI)',
    descripcion: 'Clasificación clínica de AMI del SANTI Study Group (Sonnery-Cottet et al.). Completa el médico evaluador.',
    secciones: [{ titulo: 'Clasificación', items: [
      { id: 'grado', texto: 'Grado de AMI', opciones: [
        ['0 - Contracción normal del VMO', '0'],
        ['1A - Déficit de activación del VMO, reversible con ejercicios simples en consultorio', '1A'],
        ['1B - Déficit de activación del VMO, no reversible con ejercicios simples', '1B'],
        ['2A - Déficit de VMO + contractura de isquiotibiales (déficit de extensión), reversible con ejercicios', '2A'],
        ['2B - Déficit de VMO + contractura de isquiotibiales, no reversible con ejercicios simples', '2B'],
        ['3 - Déficit de extensión crónico estructural (retracción capsular posterior)', '3']] }
    ] }],
    calcular(r) {
      return [{ subescala: 'Grado', puntaje: '', interpretacion: r.grado }];
    }
  },

  /* ── KSS 1989 ── */
  {
    id: 'kss_1989',
    nombre: 'KSS - Knee Society Score (Insall 1989)',
    descripcion: 'Knee Score (evaluación clínica, completa el médico) y Function Score. Cada subescala 0-100.',
    secciones: [
      { titulo: 'Knee Score - Evaluación clínica', items: [
        { id: 'dolor', texto: 'Dolor', opciones: [['Ninguno', 50], ['Leve u ocasional', 45], ['Solo al subir o bajar escaleras', 40],
          ['Al caminar y en escaleras', 30], ['Moderado - ocasional', 20], ['Moderado - continuo', 10], ['Severo', 0]] },
        { id: 'arco', texto: 'Arco de flexión total (grados)', tipo: 'numero', min: 0, max: 200,
          ayuda: 'Se calcula 1 punto cada 8° (máximo 25).' },
        { id: 'ap', texto: 'Estabilidad anteroposterior (cajón anterior/posterior)', opciones: [['< 5 mm', 10], ['5 a 10 mm', 5], ['> 10 mm', 0]] },
        { id: 'ml', texto: 'Estabilidad mediolateral (estrés varo/valgo a 20°-30° de flexión)', opciones: [['< 5°', 15], ['6° a 9°', 10], ['10° a 14°', 5], ['≥ 15°', 0]] },
        { id: 'contractura', texto: 'Contractura en flexión (déficit de extensión pasiva)', opciones: [['Ninguna (< 5°)', 0], ['5° a 10°', 2], ['10° a 15°', 5], ['16° a 20°', 10], ['> 20°', 15]] },
        { id: 'lag', texto: 'Déficit de extensión activa (lag extensor)', opciones: [['Ninguno', 0], ['< 10°', 5], ['10° a 20°', 10], ['> 20°', 15]] },
        { id: 'alineacion', texto: 'Alineación tibiofemoral anatómica en Rx (grados; valgo positivo, varo negativo)', tipo: 'numero', min: -45, max: 45,
          ayuda: 'Ej.: 7 = 7° de valgo; -3 = 3° de varo. La deducción se calcula sola.' }
      ] },
      { titulo: 'Function Score - Evaluación funcional', items: [
        { id: 'caminata', texto: 'Caminata', opciones: [['Ilimitada', 50], ['Más de 10 cuadras (> 1.000 m)', 40], ['5 a 10 cuadras (500 a 1.000 m)', 30],
          ['Menos de 5 cuadras (< 500 m)', 20], ['Solo dentro del domicilio', 10], ['Incapaz de caminar', 0]] },
        { id: 'escaleras', texto: 'Escaleras', opciones: [['Sube y baja normalmente sin pasamanos', 50], ['Sube normal, baja usando pasamanos', 40],
          ['Sube y baja usando pasamanos', 30], ['Sube usando pasamanos, incapaz de bajar', 15], ['Incapaz de subir o bajar', 0]] },
        { id: 'ayudas', texto: 'Ayudas de marcha', opciones: [['Ninguna', 0], ['Un bastón', 5], ['Dos bastones', 10], ['Muletas o andador', 20]] }
      ] }
    ],
    calcular(r) {
      const escala = [[80, 'Excelente'], [70, 'Bueno'], [60, 'Regular'], [0, 'Malo']];
      const rom = Math.min(25, Math.floor(r.arco / 8));
      const knee = Math.max(0, r.dolor + rom + r.ap + r.ml - r.contractura - r.lag - deduccionAlineacionKss_(r.alineacion));
      const func = Math.max(0, r.caminata + r.escaleras - r.ayudas);
      return [
        { subescala: 'Knee Score', puntaje: knee, interpretacion: interpretar_(knee, escala) },
        { subescala: 'Function Score', puntaje: func, interpretacion: interpretar_(func, escala) }
      ];
    }
  },

  /* ── KSS 2011 (New Knee Society Knee Scoring System) ── */
  {
    id: 'kss_2011',
    nombre: 'KSS 2011 - New Knee Society Knee Scoring System',
    descripcion: 'Scuderi et al. / Noble et al., 2012. Cuatro subescalas independientes que no se suman entre sí: evaluación objetiva (médico), satisfacción, expectativas y actividades funcionales (paciente).',
    secciones: [
      { titulo: 'Evaluación objetiva (completa el médico)', items: [
        { id: 'charnley', texto: 'Categoría de Charnley', opciones: [
          ['A - Unilateral (rodilla opuesta asintomática)', 'A'], ['B1 - Bilateral (opuesta sintomática)', 'B1'],
          ['B2 - Bilateral (opuesta con prótesis)', 'B2'], ['C - Múltiples articulaciones / comorbilidad médica', 'C']] },
        { id: 'alineacion', texto: 'Alineación anatómica en Rx de frente con carga', opciones: [
          ['Neutra (2° a 10° de valgo)', 25], ['Varo leve (< 2° de valgo a 3° de varo) o valgo leve (11° a 15°)', 15],
          ['Varo moderado (4° a 8°) o valgo moderado (16° a 20°)', 5], ['Varo severo (> 8°) o valgo severo (> 20°)', 0]] },
        { id: 'ml', texto: 'Inestabilidad mediolateral (estrés varo/valgo a 20°-30°)', opciones: [['< 5 mm', 15], ['5 a 9 mm', 10], ['≥ 10 mm', 0]] },
        { id: 'ap', texto: 'Inestabilidad anteroposterior (cajón a 90°)', opciones: [['< 5 mm', 10], ['5 a 9 mm', 5], ['≥ 10 mm', 0]] },
        { id: 'arco', texto: 'Arco total de movimiento (grados, de máxima extensión a máxima flexión)', tipo: 'numero', min: 0, max: 200,
          ayuda: '1 punto cada 5° (máximo 25 puntos).' },
        { id: 'dolor_plano', texto: 'Dolor al caminar en superficie plana (0 = ninguno, 10 = máximo)', tipo: 'numero', min: 0, max: 10 },
        { id: 'dolor_escaleras', texto: 'Dolor al subir o bajar escaleras / pendientes (0 = ninguno, 10 = máximo)', tipo: 'numero', min: 0, max: 10 },
        { id: 'normal', texto: '¿Siente su rodilla "normal"?', opciones: [['Siempre', 5], ['A veces', 3], ['Nunca', 0]] },
        { id: 'contractura', texto: 'Contractura en flexión (KSS 2011)', opciones: [['Ninguna (< 5°)', 0], ['5° a 10°', 2], ['11° a 15°', 5], ['16° a 20°', 10], ['> 20°', 15]] },
        { id: 'lag', texto: 'Déficit de extensión activa (lag extensor) (KSS 2011)', opciones: [['Ninguno', 0], ['< 10°', 5], ['10° a 20°', 10], ['> 20°', 15]] }
      ] },
      { titulo: 'Satisfacción del paciente', descripcion: '¿Qué tan satisfecho/a está actualmente con el alivio del dolor / función de su rodilla...',
        items: [['sat1', '...mientras está sentado/a?'], ['sat2', '...mientras está acostado/a en la cama?'], ['sat3', '...al levantarse de la cama?'],
                ['sat4', '...al realizar tareas domésticas livianas?'], ['sat5', '...al realizar actividades recreativas de ocio?']]
          .map(([id, texto]) => ({ id, texto: 'Satisfacción ' + texto, opciones: [['Muy insatisfecho/a', 0], ['Insatisfecho/a', 2], ['Neutral', 4], ['Satisfecho/a', 6], ['Muy satisfecho/a', 8]] })) },
      { titulo: 'Expectativas del paciente', descripcion: 'Antes de la cirugía: ¿qué espera? Después de la cirugía: ¿cómo se cumplieron sus expectativas? Use la opción que corresponda a su instancia.',
        items: [['exp1', 'El alivio del dolor en su rodilla'], ['exp2', 'Su capacidad para realizar las actividades de la vida diaria'],
                ['exp3', 'Su capacidad para realizar actividades recreativas, deportivas o de ocio']]
          .map(([id, texto]) => ({ id, texto: 'Expectativas: ' + texto, opciones: [
            ['1 - Nada (preop) / Mucho peor de lo esperado (postop)', 1], ['2 - Un poco (preop) / Algo peor (postop)', 2],
            ['3 - Moderadamente (preop) / Igual a lo esperado (postop)', 3], ['4 - Mucho (preop) / Algo mejor (postop)', 4],
            ['5 - Totalmente (preop) / Mucho mejor (postop)', 5]] })) },
      { titulo: 'Actividades funcionales - Caminar y estar de pie', items: [
        { id: 'de_pie', texto: '¿Cuánto tiempo puede estar de pie cómodamente?', opciones: [['No puedo', 0], ['0 a 5 minutos', 3], ['6 a 15 minutos', 6], ['16 a 30 minutos', 9], ['31 a 60 minutos', 12], ['Más de 1 hora', 15]] },
        { id: 'caminar', texto: '¿Cuánto puede caminar sin detenerse?', opciones: [['No puedo caminar', 0], ['0 a 5 minutos', 3], ['6 a 15 minutos', 6], ['16 a 30 minutos', 9], ['31 a 60 minutos', 12], ['Más de 1 hora / ilimitado', 15]] },
        { id: 'ayudas', texto: 'Ayudas para la marcha', opciones: [['Ninguna', 0], ['Bastón', 4], ['Dos bastones o muletas', 8], ['Andador o silla de ruedas', 10]] }
      ] },
      { titulo: 'Actividades funcionales - Estándar, avanzadas y discrecionales', descripcion: 'Grado de dificultad para cada actividad.',
        items: [].concat(
          [['std1', 'Caminar en superficie irregular'], ['std2', 'Girar o pivotear sobre la pierna'], ['std3', 'Subir o bajar escaleras'],
           ['std4', 'Levantarse de una silla baja sin brazos'], ['std5', 'Entrar o salir de un automóvil'], ['std6', 'Desplazarse lateralmente'],
           ['adv1', 'Subir una escalera de mano o taburete'], ['adv2', 'Transportar una bolsa de compras durante una cuadra'],
           ['adv3', 'Ponerse en cuclillas'], ['adv4', 'Arrodillarse'], ['adv5', 'Correr o trotar']]
            .map(([id, texto]) => ({ id, texto, opciones: dificultadKss_() })),
          [1, 2, 3].reduce((acc, n) => acc.concat([
            { id: 'disc' + n + '_nombre', texto: 'Actividad elegida por el paciente ' + n + ' (nombre)', tipo: 'texto', opcional: true,
              ayuda: 'Ej.: ciclismo, natación, golf, jardinería, baile, tenis, caminata rápida.' },
            { id: 'disc' + n, texto: 'Actividad elegida por el paciente ' + n + ' (dificultad)', opciones: dificultadKss_(), opcional: true }
          ]), [])) }
    ],
    calcular(r) {
      const rom = Math.min(25, Math.floor(r.arco / 5));
      const sintomas = (10 - r.dolor_plano) + (10 - r.dolor_escaleras) + r.normal;
      const objetiva = Math.max(0, r.alineacion + r.ml + r.ap + rom + sintomas - r.contractura - r.lag);
      const satisf = sumar_(r, ['sat1', 'sat2', 'sat3', 'sat4', 'sat5']);
      const expect = sumar_(r, ['exp1', 'exp2', 'exp3']);
      const caminar = Math.max(0, r.de_pie + r.caminar - r.ayudas);
      const funcional = caminar + sumar_(r, ['std1', 'std2', 'std3', 'std4', 'std5', 'std6']) +
        sumar_(r, ['adv1', 'adv2', 'adv3', 'adv4', 'adv5']) + sumar_(r, ['disc1', 'disc2', 'disc3']);
      return [
        { subescala: 'Evaluación objetiva', puntaje: objetiva, interpretacion: 'Charnley ' + (r.charnley || '') },
        { subescala: 'Satisfacción', puntaje: satisf, interpretacion: '' },
        { subescala: 'Expectativas', puntaje: expect, interpretacion: '' },
        { subescala: 'Actividades funcionales', puntaje: funcional, interpretacion: '' }
      ];
    }
  },

  /* ── ACL-DSM (ACL Donor Site Morbidity Questionnaire) ── */
  {
    id: 'acl_dsm',
    nombre: 'ACL-DSM - Morbilidad del sitio donante (LCA)',
    descripcion: 'ACL Donor Site Morbidity Questionnaire. 10 ítems de 0 a 10 puntos; total 0-100 (100 = sin morbilidad).',
    secciones: [{ titulo: 'Sitio donante', items: [
      ['a', '¿Tiene dolor en el sitio donante?', ['Ninguno', 'Al tacto', 'Leve o periódico', 'Constante']],
      ['b', '¿Tiene adormecimiento (hipoestesia)?', ['No / no molesta', 'Levemente disminuida', 'Moderadamente disminuida, pero conserva el tacto superficial', 'Tacto superficial completamente abolido, pero conserva la presión']],
      ['c', '¿De qué tamaño es la zona adormecida?', ['Ninguna', 'Del tamaño de una moneda (aprox. 2 cm)', 'Como la palma de la mano', 'Demasiado grande para medir']],
      ['d', '¿Tiene dolor al arrodillarse en el sitio donante?', ['Sin dolor al arrodillarse', 'Dolor leve al arrodillarse', 'No puede arrodillarse en superficies duras (sí con almohadilla o cojín)', 'No puede arrodillarse en absoluto']],
      ['e', '¿Tiene dificultad para subir o bajar escaleras?', ['Sin dificultad', 'Dolor leve al bajar', 'Dolor al subir y al bajar', 'No puede']],
      ['f', '¿Tiene dolor en la parte anterior de la rodilla?', ['Ninguno', 'Dolor con la actividad', 'Dolor con el movimiento pasivo', 'Dolor constante']],
      ['g', '¿Siente debilidad en la rodilla?', ['Ninguna', 'Ocasionalmente en actividades deportivas', 'Ocasionalmente en actividades diarias', 'Debilidad constante']],
      ['h', '¿Le duele estar sentado mucho tiempo con la rodilla doblada?', ['Sin dolor con cualquier flexión', 'Dolor con la rodilla flexionada más de 90°', 'Dolor con la rodilla flexionada entre 60° y 90°', 'Dolor con cualquier grado de flexión']],
      ['i', '¿Está conforme con el aspecto de su cicatriz?', ['Sí', 'Mayormente', 'Neutral', 'No me gusta el aspecto de mi cicatriz']],
      ['j', '¿Tiene atrofia del cuádriceps (músculo del muslo)?', ['Ninguna', 'Leve', 'Moderada', 'Severa']]
    ].map(([id, texto, ops]) => ({ id, texto, opciones: ops.map((o, i) => [o, [10, 6.7, 3.3, 0][i]]) })) }],
    calcular(r) {
      const total = redondear_(sumar_(r, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']), 1);
      return [{ subescala: 'Total', puntaje: total, interpretacion: interpretar_(total, [[93.3, 'Excelente'], [80, 'Bueno'], [50, 'Regular'], [0, 'Malo']]) }];
    }
  }
];

function dificultadKss_() {
  return [['Sin dificultad', 5], ['Dificultad leve', 4], ['Dificultad moderada', 3], ['Dificultad severa', 2],
          ['Dificultad muy severa', 1], ['No puedo / no lo hago por la rodilla', 0]];
}

function nivelesTegner_() {
  return [
    ['10 - Deporte competitivo: fútbol nivel nacional / élite', 10],
    ['9 - Deporte competitivo: fútbol de ligas inferiores, hockey sobre hielo, lucha, gimnasia', 9],
    ['8 - Deporte competitivo: squash o bádminton, atletismo (saltos), esquí alpino', 8],
    ['7 - Competitivo: tenis, atletismo (carreras), motocross, handball, básquet. Recreativo: fútbol, hockey, squash, saltos, cross-country', 7],
    ['6 - Recreativo: tenis, bádminton, handball, básquet, esquí alpino, trote al menos 5 veces por semana', 6],
    ['5 - Trabajo pesado (construcción, forestal). Competitivo: ciclismo, esquí de fondo. Recreativo: trote en terreno irregular al menos 2 veces por semana', 5],
    ['4 - Trabajo moderadamente pesado (camionero, limpieza pesada). Recreativo: ciclismo, esquí de fondo, trote en terreno plano al menos 2 veces por semana', 4],
    ['3 - Trabajo liviano (enfermería). Competitivo y recreativo: natación. Caminar en el bosque es posible', 3],
    ['2 - Trabajo liviano. Caminar en terreno irregular es posible, pero no en el bosque', 2],
    ['1 - Trabajo sedentario. Caminar en terreno plano es posible', 1],
    ['0 - Licencia por enfermedad o pensión por discapacidad debido a problemas de rodilla', 0]
  ];
}

/* ───────────────────────── Utilidades de cálculo ───────────────────────── */

function sumar_(r, ids) { return ids.reduce((a, id) => a + (typeof r[id] === 'number' ? r[id] : 0), 0); }
function redondear_(x, dec) { const f = Math.pow(10, dec); return Math.round(x * f) / f; }
function interpretar_(x, cortes) { for (const [min, txt] of cortes) if (x >= min) return txt; return ''; }

function deduccionAlineacionKss_(x) {
  if (typeof x !== 'number' || isNaN(x)) return 0;
  if (x >= 5 && x <= 10) return 0;
  if (x >= 0 && x < 5) return Math.round(3 * (5 - x));
  if (x > 10 && x <= 15) return Math.round(3 * (x - 10));
  return 20;
}

/* ───────────────────────── Instalación ───────────────────────── */

function instalar() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  const ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) ss = SpreadsheetApp.openById(ssId);
  else { ss = SpreadsheetApp.create(NOMBRE_PLANILLA); props.setProperty('SPREADSHEET_ID', ss.getId()); }

  const res = obtenerHoja_(ss, HOJA_RESULTADOS, ENCABEZADOS_RESULTADOS);
  const indice = obtenerHoja_(ss, HOJA_INDICE, ['Score', 'Link para cargar (compartir)', 'Link de edición (solo administrador)']);

  SCORES.forEach(def => {
    validarDefinicion_(def);
    const clave = 'FORM_' + def.id;
    if (props.getProperty(clave)) return; // ya existe
    const form = crearFormulario_(def);
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    props.setProperty(clave, form.getId());
    indice.appendRow([def.nombre, form.getPublishedUrl(), form.getEditUrl()]);
  });

  // Un único disparador en la planilla para todas las respuestas
  const existe = ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'alEnviarRespuesta');
  if (!existe) ScriptApp.newTrigger('alEnviarRespuesta').forSpreadsheet(ss).onFormSubmit().create();

  // Clave para que los lectores vean resultados desde la app
  if (!props.getProperty('CLAVE_LECTURA')) {
    const clave = Utilities.getUuid().split('-')[0].toUpperCase();
    props.setProperty('CLAVE_LECTURA', clave);
    indice.appendRow(['', '', '']);
    indice.appendRow(['Clave de lectura para la app (compartir solo con lectores)', clave, '']);
  }

  SpreadsheetApp.flush();
  ss.getSheetByName('Sheet1') && ss.getSheets().length > 1 && ss.deleteSheet(ss.getSheetByName('Sheet1'));
  ss.getSheetByName('Hoja 1') && ss.getSheets().length > 1 && ss.deleteSheet(ss.getSheetByName('Hoja 1'));
  Logger.log('Planilla: ' + ss.getUrl());
  Logger.log('Los links de cada formulario están en la pestaña "' + HOJA_INDICE + '".');
  res.activate();
}

function crearFormulario_(def) {
  const form = FormApp.create(def.nombre);
  form.setDescription(def.descripcion || '')
      .setCollectEmail(false)
      .setAllowResponseEdits(false)
      .setShowLinkToRespondAgain(true)
      .setProgressBar(true)
      .setConfirmationMessage('Datos guardados. ¡Gracias!');

  form.addSectionHeaderItem().setTitle('Datos de la evaluación');
  CAMPOS_COMUNES.forEach(it => agregarItem_(form, it));

  def.secciones.forEach(sec => {
    const pb = form.addPageBreakItem().setTitle(sec.titulo);
    if (sec.descripcion) pb.setHelpText(sec.descripcion);
    sec.items.forEach(it => agregarItem_(form, it));
  });
  return form;
}

function agregarItem_(form, it) {
  let item;
  if (it.opciones) {
    item = form.addMultipleChoiceItem().setTitle(it.texto).setChoiceValues(it.opciones.map(o => o[0]));
  } else if (it.tipo === 'fecha') {
    item = form.addDateItem().setTitle(it.texto);
  } else if (it.tipo === 'numero') {
    item = form.addTextItem().setTitle(it.texto);
    item.setValidation(FormApp.createTextValidation()
      .setHelpText('Ingresar un número entre ' + it.min + ' y ' + it.max)
      .requireNumberBetween(it.min, it.max).build());
  } else {
    item = form.addTextItem().setTitle(it.texto);
  }
  if (it.ayuda) item.setHelpText(it.ayuda);
  item.setRequired(!it.opcional);
}

function obtenerHoja_(ss, nombre, encabezados) {
  let sh = ss.getSheetByName(nombre);
  if (!sh) {
    sh = ss.insertSheet(nombre);
    sh.appendRow(encabezados);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, encabezados.length).setFontWeight('bold');
  }
  return sh;
}

function validarDefinicion_(def) {
  const titulos = new Set(CAMPOS_COMUNES.map(c => c.texto));
  def.secciones.forEach(sec => sec.items.forEach(it => {
    if (titulos.has(it.texto)) throw new Error('Título repetido en ' + def.id + ': ' + it.texto);
    titulos.add(it.texto);
  }));
}

/* ───────────────────────── Procesamiento de respuestas ───────────────────────── */

function alEnviarRespuesta(e) {
  const hoja = e.range.getSheet();
  const def = definicionPorHoja_(hoja);
  if (!def) return;
  const respuestas = {};
  Object.keys(e.namedValues).forEach(k => { respuestas[k.trim()] = e.namedValues[k][0]; });
  const id = hoja.getName() + '#' + e.range.getRow();
  registrarResultado_(def, respuestas, id, new Date());
}

/** Recalcula toda la pestaña Resultados desde las respuestas guardadas en cada formulario. */
function reprocesarTodo() {
  const props = PropertiesService.getScriptProperties();
  const ss = SpreadsheetApp.openById(props.getProperty('SPREADSHEET_ID'));
  const res = ss.getSheetByName(HOJA_RESULTADOS);
  if (res.getLastRow() > 1) res.getRange(2, 1, res.getLastRow() - 1, res.getLastColumn()).clearContent();
  SCORES.forEach(def => {
    const formId = props.getProperty('FORM_' + def.id);
    if (!formId) return;
    FormApp.openById(formId).getResponses().forEach(fr => {
      const respuestas = {};
      fr.getItemResponses().forEach(ir => { respuestas[ir.getItem().getTitle().trim()] = String(ir.getResponse()); });
      registrarResultado_(def, respuestas, fr.getId(), fr.getTimestamp());
    });
  });
  // Cargas hechas desde la app: se recalculan desde la pestaña "Respuestas app"
  const crudas = ss.getSheetByName('Respuestas app');
  if (crudas) crudas.getDataRange().getValues().slice(1).forEach(f => {
    const def = SCORES.find(d => d.id === f[2]);
    if (def) registrarResultado_(def, porTitulo_(def, JSON.parse(f[3])), f[1], f[0]);
  });
}

function definicionPorHoja_(hoja) {
  const url = hoja.getFormUrl();
  if (!url) return null;
  const formId = FormApp.openByUrl(url).getId();
  const props = PropertiesService.getScriptProperties();
  return SCORES.find(d => props.getProperty('FORM_' + d.id) === formId) || null;
}

/** Convierte respuestas (por título de ítem) en valores y puntajes. No escribe nada. */
function calcularRespuesta_(def, respuestasPorTitulo) {
  const comunes = {};
  CAMPOS_COMUNES.forEach(c => { comunes[c.id] = valorItem_(c, respuestasPorTitulo[c.texto]); });
  const r = {};
  def.secciones.forEach(sec => sec.items.forEach(it => { r[it.id] = valorItem_(it, respuestasPorTitulo[it.texto]); }));
  return { comunes, r, resultados: def.calcular(r, def) };
}

function registrarResultado_(def, respuestasPorTitulo, idRespuesta, fechaCarga) {
  const { comunes, r, resultados } = calcularRespuesta_(def, respuestasPorTitulo);
  const detalle = JSON.stringify(r);
  const ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID'));
  const filas = resultados.map(x => [
    idRespuesta, fechaCarga, def.id, String(comunes.paciente || '').trim().toUpperCase(), comunes.fecha,
    comunes.lado, comunes.instancia, comunes.meses === undefined ? '' : comunes.meses, comunes.evaluador || '',
    x.subescala, x.puntaje, x.interpretacion, detalle
  ]);
  const sh = ss.getSheetByName(HOJA_RESULTADOS);
  sh.getRange(sh.getLastRow() + 1, 1, filas.length, filas[0].length).setValues(filas);
  return resultados;
}

/** Convierte la respuesta textual del formulario al valor definido (puntos, código o número). */
function valorItem_(it, texto) {
  if (texto === undefined || texto === null || texto === '') return undefined;
  if (it.opciones) {
    const o = it.opciones.find(op => op[0] === texto);
    return o ? o[1] : undefined;
  }
  if (it.tipo === 'numero') {
    const n = parseFloat(String(texto).replace(',', '.'));
    return isNaN(n) ? undefined : n;
  }
  return texto;
}


/* ───────────────────────── API web para la app instalable ─────────────────────────
 * Publicar: Implementar → Nueva implementación → Aplicación web
 *           Ejecutar como: Yo · Quién tiene acceso: Cualquier usuario
 *   GET  ?accion=definiciones            → scores y campos (sin fórmulas)
 *   GET  ?accion=resultados&clave=XXXX   → filas de "Resultados" (solo con clave de lectura)
 *   POST {scoreId, idCliente, comunes:{}, respuestas:{}} → guarda y devuelve los puntajes
 */

function doGet(e) {
  const p = (e && e.parameter) || {};
  const accion = p.accion || 'definiciones';
  if (accion === 'definiciones') {
    return json_({ ok: true, comunes: CAMPOS_COMUNES.map(itemPublico_), scores: SCORES.map(defPublica_) });
  }
  if (accion === 'resultados') {
    if (!claveValida_(p.clave)) return json_({ ok: false, error: 'Clave de lectura incorrecta' });
    const sh = planilla_().getSheetByName(HOJA_RESULTADOS);
    const datos = sh.getDataRange().getValues();
    const filas = datos.slice(1).map(f => f.map(v => v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') : v));
    return json_({ ok: true, encabezados: datos[0], filas });
  }
  if (accion === 'verificar') return json_({ ok: claveValida_(p.clave) });
  return json_({ ok: false, error: 'Acción desconocida' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const body = JSON.parse(e.postData.contents);
    const def = SCORES.find(d => d.id === body.scoreId);
    if (!def) return json_({ ok: false, error: 'Score desconocido: ' + body.scoreId });
    const idResp = 'app#' + String(body.idCliente || Utilities.getUuid());

    lock.waitLock(20000);
    const ss = planilla_();
    const res = ss.getSheetByName(HOJA_RESULTADOS);
    // Evita duplicados si la app reintenta un envío ya guardado
    const yaEsta = res.getRange('A:A').createTextFinder(idResp).matchEntireCell(true).findNext();
    if (yaEsta) {
      const { resultados } = calcularRespuesta_(def, porTitulo_(def, body));
      return json_({ ok: true, duplicado: true, resultados });
    }
    const crudas = obtenerHoja_(ss, 'Respuestas app', ['Fecha de carga', 'ID respuesta', 'Score', 'Datos (JSON)']);
    crudas.appendRow([new Date(), idResp, def.id, JSON.stringify({ comunes: body.comunes, respuestas: body.respuestas })]);
    const resultados = registrarResultado_(def, porTitulo_(def, body), idResp, new Date());
    return json_({ ok: true, resultados });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

/** La app manda valores por id de ítem; el cálculo usa títulos (igual que Forms). */
function porTitulo_(def, body) {
  const m = {};
  CAMPOS_COMUNES.forEach(c => { m[c.texto] = (body.comunes || {})[c.id]; });
  def.secciones.forEach(sec => sec.items.forEach(it => { m[it.texto] = (body.respuestas || {})[it.id]; }));
  return m;
}

function itemPublico_(it) {
  const o = { id: it.id, texto: it.texto, tipo: it.opciones ? 'opcion' : (it.tipo || 'texto') };
  if (it.opciones) o.opciones = it.opciones.map(x => x[0]);
  if (it.ayuda) o.ayuda = it.ayuda;
  if (it.opcional) o.opcional = true;
  if (it.min !== undefined) o.min = it.min;
  if (it.max !== undefined) o.max = it.max;
  return o;
}

function defPublica_(d) {
  return { id: d.id, nombre: d.nombre, descripcion: d.descripcion || '',
    secciones: d.secciones.map(s => ({ titulo: s.titulo, descripcion: s.descripcion || '', items: s.items.map(itemPublico_) })) };
}

function planilla_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Falta ejecutar instalar()');
  return SpreadsheetApp.openById(id);
}

function claveValida_(clave) {
  const real = PropertiesService.getScriptProperties().getProperty('CLAVE_LECTURA');
  return !!real && String(clave || '').trim().toUpperCase() === real;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Muestra en el registro la clave de lectura actual (por si se pierde). */
function verClaveLectura() { Logger.log(PropertiesService.getScriptProperties().getProperty('CLAVE_LECTURA')); }

// Exportar para pruebas locales con Node (Apps Script ignora esto).
if (typeof module !== 'undefined') module.exports = { SCORES, CAMPOS_COMUNES, valorItem_, deduccionAlineacionKss_, calcularRespuesta_, porTitulo_, defPublica_, itemPublico_ };
