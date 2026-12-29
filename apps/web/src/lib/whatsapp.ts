/** Chat de WhatsApp con un teléfono internacional ("+54 341 555 1234").
 * Los celulares argentinos llevan un 9 después del 54. */
export function whatsappLink(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '').replace(/^540?(?!9)/, '549');
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}
