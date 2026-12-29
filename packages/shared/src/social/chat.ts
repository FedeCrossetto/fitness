/**
 * Mensajes de un chat que se muestran apenas se envían, antes de que el servidor
 * los confirme. El aviso en vivo del propio mensaje puede llegar antes que esa
 * confirmación: sin esto, se veía dos veces.
 */
interface ChatMessage {
  id: string;
  content: string;
}

const PENDING = 'temp-';

export const pendingMessageId = (): string => `${PENDING}${Date.now()}`;

/** Llegó un mensaje en vivo. `own` = lo mandó esta misma persona. */
export function addIncomingMessage<T extends ChatMessage>(messages: T[], incoming: T, own: boolean): T[] {
  if (messages.some((m) => m.id === incoming.id)) return messages;
  if (own && messages.some((m) => m.id.startsWith(PENDING) && m.content === incoming.content)) return messages;
  return [...messages, incoming];
}

/** El servidor confirmó un envío: ocupa el lugar del provisorio. */
export function confirmSentMessage<T extends ChatMessage>(messages: T[], pendingId: string, saved: T): T[] {
  return messages.filter((m) => m.id !== saved.id).map((m) => (m.id === pendingId ? saved : m));
}
