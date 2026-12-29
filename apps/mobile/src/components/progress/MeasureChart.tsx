import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatShortDate } from '../../lib/dates';
import { formatMeasure, type Measure, type MeasureEntry } from '../../lib/measures';
import { spacing, useTheme } from '../../theme';
import { AppText } from '../common';
import { LineChart } from '../charts';
import { useTranslation } from '../../stores/i18nStore';

/** Cómo cambió una medida. Con una sola carga muestra la línea de base y un aviso. */
export function MeasureChart({ measure, history, height = 160 }: { measure: Measure; history: MeasureEntry[]; height?: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 ? (
        <LineChart
          data={[...history].reverse().map((entry) => ({ label: formatShortDate(entry.date), value: entry.value }))}
          width={width}
          height={height}
          soft
          curved
          formatValue={(value) => formatMeasure(measure, value)}
        />
      ) : <View style={{ height }} />}
      {history.length === 1 ? (
        <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.hint}>{t.progress.need_second_measurement}</AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { marginTop: spacing.xxs },
});
