import React from 'react';
import {View, StyleSheet, ViewStyle} from 'react-native';
import RNLinearGradient, {
  LinearGradientProps,
} from 'react-native-linear-gradient';

const adjustRadius = (
  radius: number | undefined,
  borderWidth: number,
): number | undefined => {
  if (typeof radius !== 'number') {
    return undefined;
  }
  return Math.max(0, radius - borderWidth);
};

/**
 * Fabric-safe LinearGradient wrapper.
 * Renders RNLinearGradient inside an absolute-fill background layer without padding
 * or borders, preventing RCTLegacyViewManagerInteropComponentView from shrinking or
 * clipping children on iOS New Architecture.
 */
export const LinearGradient: React.FC<LinearGradientProps> = ({
  colors,
  start,
  end,
  locations,
  useAngle,
  angleCenter,
  angle,
  style,
  children,
  ...rest
}) => {
  const flatStyle = StyleSheet.flatten(style) as ViewStyle | undefined;
  const borderWidth =
    typeof flatStyle?.borderWidth === 'number' ? flatStyle.borderWidth : 0;

  const clipStyle: ViewStyle = {
    overflow: 'hidden',
    borderRadius: adjustRadius(
      typeof flatStyle?.borderRadius === 'number'
        ? flatStyle.borderRadius
        : undefined,
      borderWidth,
    ),
    borderTopLeftRadius: adjustRadius(
      typeof flatStyle?.borderTopLeftRadius === 'number'
        ? flatStyle.borderTopLeftRadius
        : undefined,
      borderWidth,
    ),
    borderTopRightRadius: adjustRadius(
      typeof flatStyle?.borderTopRightRadius === 'number'
        ? flatStyle.borderTopRightRadius
        : undefined,
      borderWidth,
    ),
    borderBottomLeftRadius: adjustRadius(
      typeof flatStyle?.borderBottomLeftRadius === 'number'
        ? flatStyle.borderBottomLeftRadius
        : undefined,
      borderWidth,
    ),
    borderBottomRightRadius: adjustRadius(
      typeof flatStyle?.borderBottomRightRadius === 'number'
        ? flatStyle.borderBottomRightRadius
        : undefined,
      borderWidth,
    ),
  };

  return (
    <View style={style} {...rest}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, clipStyle]}>
        <RNLinearGradient
          colors={colors}
          start={start}
          end={end}
          locations={locations}
          useAngle={useAngle}
          angleCenter={angleCenter}
          angle={angle}
          style={StyleSheet.absoluteFill}
        />
      </View>
      {children}
    </View>
  );
};

export default LinearGradient;
