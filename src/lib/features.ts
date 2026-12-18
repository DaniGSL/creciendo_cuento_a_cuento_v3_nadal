/**
 * Interruptores de funciones de la campaña.
 *
 * SAGAS: en la campaña de Navidad la opción de continuar un cuento como saga
 * está oculta en la web y bloqueada en el servidor, para que nadie se confunda.
 * El código y los datos de sagas existentes se conservan (la biblioteca sigue
 * agrupando los capítulos ya creados).
 *
 * Para reactivarlas: poner NEXT_PUBLIC_SAGAS_ENABLED=true en Vercel y
 * volver a desplegar (la variable se fija al compilar).
 */
export const SAGAS_ENABLED = process.env.NEXT_PUBLIC_SAGAS_ENABLED === "true";
