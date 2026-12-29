import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ErrorState } from './ErrorState';
import { currentTexts } from '../../stores/i18nStore';

interface State {
  error: string | null;
}

/** Si una pantalla falla al dibujarse, muestra un aviso con "Reintentar" en vez de cerrar la app. */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    if (__DEV__) console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.error === null) return this.props.children;
    return (
      <View style={styles.container}>
        <ErrorState message={__DEV__ ? this.state.error : currentTexts().ui.screen_error} onRetry={() => this.setState({ error: null })} />
      </View>
    );
  }
}

const styles = StyleSheet.create({ container: { flex: 1, justifyContent: 'center' } });
