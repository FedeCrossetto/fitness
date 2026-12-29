import { describe, expect, it } from 'vitest';
import { addIncomingMessage, confirmSentMessage, pendingMessageId } from './chat';

const old = { id: 'a', content: 'Hola' };
const saved = { id: 'b', content: 'Listo' };

describe('mensajes del chat', () => {
  it('no repite el propio, llegue antes o después de la confirmación', () => {
    const pending = { id: pendingMessageId(), content: 'Listo' };
    const sending = [old, pending];
    expect(confirmSentMessage(addIncomingMessage(sending, saved, true), pending.id, saved)).toEqual([old, saved]);
    expect(addIncomingMessage(confirmSentMessage(sending, pending.id, saved), saved, true)).toEqual([old, saved]);
  });

  it('suma los de la otra persona aunque digan lo mismo', () => {
    const pending = { id: pendingMessageId(), content: 'Listo' };
    expect(addIncomingMessage([pending], saved, false)).toEqual([pending, saved]);
  });
});
