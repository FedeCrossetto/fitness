import { requireOptionalNativeModule, type NativeModule } from 'expo';

export interface ApplePlace {
  name: string;
  city: string;
  region: string;
  latitude: number;
  longitude: number;
}

declare class ResetPlacesModule extends NativeModule {
  nearbyGyms(latitude: number, longitude: number, radius: number): Promise<ApplePlace[]>;
  search(text: string, latitude: number, longitude: number): Promise<ApplePlace[]>;
}

/** null en Android, en la web y en Expo Go: ahí los lugares salen de OpenStreetMap. */
export const applePlaces = requireOptionalNativeModule<ResetPlacesModule>('ResetPlaces');
