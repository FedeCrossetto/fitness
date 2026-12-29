import { requireOptionalNativeModule, type NativeModule } from 'expo';

export interface StoreProduct {
  id: string;
  amount: number;
  /** Precio completo, con la moneda y el formato de la tienda de la persona. */
  price: string;
  /** El mismo precio repartido por mes. */
  perMonth: string;
}

type PurchaseResult = { status: 'purchased'; id: string } | { status: 'pending' | 'cancelled' };

declare class ResetStoreModule extends NativeModule<{ onTransaction: (transaction: { id: string }) => void }> {
  getProducts(ids: string[]): Promise<StoreProduct[]>;
  purchase(productId: string, account: string): Promise<PurchaseResult>;
  getUnfinished(): Promise<string[]>;
  restore(): Promise<string[]>;
  finish(id: string): Promise<void>;
}

/** null en Android, en la web y en Expo Go, donde no hay App Store. */
export const appStore = requireOptionalNativeModule<ResetStoreModule>('ResetStore');
