// English / Spanish. Default Spanish (the team reads Spanish). English strings are the lookup keys.
// Plant names are never translated.
let lang = 'es';
try { const v = localStorage.getItem('en_lang'); if (v === 'en' || v === 'es') lang = v; } catch (e) { /* ignore */ }
export const getLang = () => lang;
export function setLang(l) { lang = l === 'en' ? 'en' : 'es'; try { localStorage.setItem('en_lang', lang); } catch (e) { /* ignore */ } document.documentElement.lang = lang; }
document.documentElement.lang = lang;

const ES = {
  // pause / end
  'Pause': 'Pausar', 'End quiz': 'Terminar quiz', 'End this quiz?': '¿Terminar este quiz?', 'Keep going': 'Seguir',
  'The questions you answered are saved, but this quiz will not count in your results.': 'Las preguntas que respondiste quedan guardadas, pero este quiz no cuenta en tus resultados.',
  // status pill
  'Saved': 'Guardado', 'Saving…': 'Guardando…', 'Offline – try again': 'Sin conexión – inténtalo otra vez', 'Problem': 'Problema',
  // login
  'Plant name training for the CTG team': 'Entrenamiento de nombres de plantas para el equipo CTG',
  'Sign in with Google to start': 'Inicia sesión con Google para empezar',
  'Language': 'Idioma', 'Demo mode: choose who you are': 'Modo demo: elige quién eres',
  'No connection. Try again.': 'Sin conexión. Inténtalo de nuevo.', 'Could not sign in': 'No se pudo iniciar sesión',
  'Google sign-in failed. Please try again.': 'Falló el inicio de sesión con Google. Inténtalo de nuevo.',
  'This Google account is not allowed to use the app. Ask your manager to add it.': 'Esta cuenta de Google no tiene permiso para usar la app. Pide a tu jefe que la agregue.',
  'The access list cannot be read right now. Try again.': 'No se puede leer la lista de acceso ahora. Inténtalo de nuevo.',
  'New day: please sign in again.': 'Nuevo día: inicia sesión otra vez.', 'Please sign in again.': 'Inicia sesión otra vez.',
  // home
  'Your level': 'Tu nivel', 'Level': 'Nivel', 'Start quiz': 'Iniciar prueba', 'Continue quiz': 'Continuar prueba', 'Start over': 'Empezar de nuevo',
  'Pick the right name from 4 options.': 'Elige el nombre correcto entre 4 opciones.',
  'Type the plant name and pick it from the list.': 'Escribe el nombre de la planta y elígelo de la lista.',
  'Same as level 2, with all the plants.': 'Igual que el nivel 2, con todas las plantas.',
  '30 questions · about 5 minutes': '30 preguntas · unos 5 minutos',
  'Welcome': 'Bienvenido',
  'Hi! Thank you for learning the names of our plants.': 'Hola! Gracias por aprender los nombres de nuestras plantas.',
  'Starting…': 'Empezando…',
  // quiz
  'Which plant is this?': '¿Qué planta es?', 'Type the plant name…': 'Escribe el nombre de la planta…', 'Answer': 'Responder',
  'No plant matches. Check the spelling.': 'Ninguna planta coincide. Revisa cómo la escribiste.', 'Pick a plant from the list.': 'Elige una planta de la lista.',
  'No photo': 'Sin foto', 'Plant photo': 'Foto de la planta', 'Plant name': 'Nombre de la planta', 'Plant names': 'Nombres de plantas', 'Clear': 'Borrar',
  // feedback
  'Correct!': '¡Correcto!', 'Not quite': 'Casi', 'Correct answer': 'Respuesta correcta', 'Your answer': 'Tu respuesta', 'Next': 'Siguiente', 'See result': 'Ver resultado',
  // result
  'Your result': 'Tu resultado', 'correct answers': 'respuestas correctas', 'Minutes': 'Minutos', 'Score': 'Puntaje',
  'Excellent!': '¡Excelente!', 'Very good!': '¡Muy bien!', 'Keep practicing!': '¡Sigue practicando!', 'Back to start': 'Volver al inicio',
  // menu
  'Signed in as': 'Sesión de', 'Theme': 'Tema', 'Automatic': 'Automático', 'Light': 'Claro', 'Dark': 'Oscuro', 'Sign out': 'Cerrar sesión', 'Not you? Sign out': '¿No eres tú? Cerrar sesión',
  'User menu': 'Menú de usuario', 'Close': 'Cerrar',
  // who / feedback popup
  'Is this you?': '¿Eres tú?', 'Yes, this is me': 'Sí, soy yo', 'No, switch user': 'No, cambiar de usuario', 'Switch user': 'Cambiar de usuario', 'Give feedback': 'Dar opinión',
  'Quick question': 'Una pregunta rápida', 'Not now': 'Ahora no', 'Send': 'Enviar', 'Skip': 'Omitir', 'Question': 'Pregunta', 'of': 'de',
  'Add photo or screenshot': 'Añadir foto o captura de pantalla', 'Photo': 'Foto', 'Remove photo': 'Quitar foto',
  'You can also paste or drop a screenshot here.': 'También puedes pegar o soltar aquí una captura de pantalla.',
  'Could not read this image.': 'No se pudo leer esta imagen.', 'Maximum 3 photos.': 'Máximo 3 fotos.', 'Could not send. Try again.': 'No se pudo enviar. Inténtalo de nuevo.',
  'Sending…': 'Enviando…', 'Thank you. This helps us improve the app.': 'Gracias. Esto nos ayuda a mejorar la app.', 'Could not load. Try again.': 'No se pudo cargar. Inténtalo de nuevo.',
  // server messages
  'Please pick a plant from the list.': 'Elige una planta de la lista.', 'Quiz not found. Please start again.': 'No se encontró la prueba. Empieza otra vez.',
  'This quiz belongs to someone else.': 'Esta prueba es de otra persona.', 'Not enough plants with photos.': 'No hay suficientes plantas con foto.',
  'Server error. Please try again.': 'Error del servidor. Inténtalo de nuevo.', 'Please pick an answer.': 'Elige una respuesta.'
};
export function t(s) { return lang === 'es' && typeof s === 'string' && ES[s] !== undefined ? ES[s] : s; }
export const tHello = n => (lang === 'es' ? 'Hola, ' : 'Hi, ') + n;
export const tQuestion = (i, n) => (lang === 'es' ? 'Pregunta ' : 'Question ') + i + (lang === 'es' ? ' de ' : ' of ') + n;
export const tOutOf = n => (lang === 'es' ? 'de ' : 'out of ') + n;
export const tContinue = (a, n) => (lang === 'es' ? 'Continuar prueba (' + a + ' de ' + n + ')' : 'Continue quiz (' + a + ' of ' + n + ')');
export const tLevel = n => (lang === 'es' ? 'Nivel ' : 'Level ') + n;
export const tOptions = n => (lang === 'es' ? n + ' plantas' : n + ' plants');
