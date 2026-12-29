import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { contactKey, type SocialPerson } from '@reset-fitness/shared';
import { matchContacts } from './social';

export interface PhoneContact {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  hashes: string[];
}

export type ContactsResult =
  | { status: 'ok'; people: (SocialPerson & { contactName: string })[]; others: PhoneContact[]; limited: boolean }
  | { status: 'ask' | 'denied' | 'rebuild' | 'error' };

/** Se carga recién al usarlo: una app instalada antes de agregar el módulo no lo tiene. */
function loadModule(): typeof import('expo-contacts') | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-contacts') as typeof import('expo-contacts');
  } catch {
    return null;
  }
}

/** iOS 18: el selector del teléfono para sumar o quitar contactos compartidos. false si no se pudo abrir. */
export async function chooseContacts(): Promise<boolean> {
  try {
    await loadModule()!.Contact.presentAccessPicker();
    return true;
  } catch {
    return false;
  }
}

/**
 * Compara la agenda con las personas de la app. A la base va solo el sha-256 de
 * cada teléfono o email; los nombres no salen del teléfono.
 */
export async function findContacts(ask: boolean): Promise<ContactsResult> {
  const contacts = loadModule();
  if (!contacts) return { status: 'rebuild' };
  try {
    let permission = await contacts.getPermissionsAsync();
    if (!permission.granted) {
      if (!ask) return { status: permission.canAskAgain ? 'ask' : 'denied' };
      permission = await contacts.requestPermissionsAsync();
      if (!permission.granted) return { status: 'denied' };
    }
    const { ContactField } = contacts;
    const all = await contacts.Contact.getAllDetails([ContactField.FULL_NAME, ContactField.PHONES, ContactField.EMAILS]);
    const hashOf = new Map<string, string>();
    const keysOf = all.map((item) => [...new Set(
      [...(item.phones ?? []).map((phone) => phone.number), ...(item.emails ?? []).map((email) => email.address)]
        .flatMap((value) => (value ? contactKey(value) ?? [] : [])),
    )]);
    await Promise.all([...new Set(keysOf.flat())].map(async (key) => {
      hashOf.set(key, await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, key));
    }));
    const list: PhoneContact[] = all.flatMap((item, index) => {
      const phone = item.phones?.[0]?.number ?? null;
      const email = item.emails?.[0]?.address ?? null;
      const name = item.fullName?.trim() || phone || email;
      return name && keysOf[index]!.length > 0 ? [{ id: item.id ?? String(index), name, phone, email, hashes: keysOf[index]!.map((key) => hashOf.get(key)!) }] : [];
    });

    const hashes = [...hashOf.values()];
    const chunks = Array.from({ length: Math.ceil(hashes.length / 1000) }, (_, i) => hashes.slice(i * 1000, (i + 1) * 1000));
    const found = (await Promise.all(chunks.map(matchContacts))).flat();
    const people = [...new Map(found.map((person) => [person.id, {
      ...person,
      contactName: list.find((contact) => contact.hashes.includes(person.hash ?? ''))?.name ?? '',
    }])).values()];
    const matched = new Set(found.map((person) => person.hash));
    return {
      status: 'ok',
      people,
      others: list.filter((contact) => !contact.hashes.some((hash) => matched.has(hash))).sort((a, b) => a.name.localeCompare(b.name)),
      limited: (permission as { accessPrivileges?: string }).accessPrivileges === 'limited',
    };
  } catch (error) {
    // Sin el módulo nativo, la primera llamada falla recién acá.
    return { status: /native module|ExpoContacts|undefined/i.test(String(error)) ? 'rebuild' : 'error' };
  }
}
