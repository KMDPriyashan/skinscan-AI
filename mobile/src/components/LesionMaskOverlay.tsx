import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import type { ImageSize, LayoutChangeEvent } from "react-native";

interface OverlayRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ContainerSize {
  width: number;
  height: number;
}

export interface LesionMaskOverlayProps {
  imageUri: string;
  mask: Float32Array;
  maskSize: number;
  showMask: boolean;
  onShowMaskChange: (showMask: boolean) => void;
  overlayColor?: string;
  imageWidth?: number;
  imageHeight?: number;
  maskCoversCenterSquare?: boolean;
  originalLabel: string;
  maskLabel: string;
  unavailableLabel: string;
  imageAccessibilityLabel: string;
}

const DISPLAY_GRID_SIZE = 32;

function isValidMask(mask: Float32Array, maskSize: number): boolean {
  return (
    Number.isInteger(maskSize) &&
    maskSize > 0 &&
    maskSize <= 512 &&
    Number.isSafeInteger(maskSize * maskSize) &&
    mask.length === maskSize * maskSize
  );
}

function createOverlayRects(
  mask: Float32Array,
  maskSize: number,
): OverlayRect[] {
  const grid = new Uint8Array(DISPLAY_GRID_SIZE * DISPLAY_GRID_SIZE);
  for (let gridY = 0; gridY < DISPLAY_GRID_SIZE; gridY += 1) {
    const startY = Math.floor((gridY * maskSize) / DISPLAY_GRID_SIZE);
    const endY = Math.max(
      startY + 1,
      Math.floor(((gridY + 1) * maskSize) / DISPLAY_GRID_SIZE),
    );
    for (let gridX = 0; gridX < DISPLAY_GRID_SIZE; gridX += 1) {
      const startX = Math.floor((gridX * maskSize) / DISPLAY_GRID_SIZE);
      const endX = Math.max(
        startX + 1,
        Math.floor(((gridX + 1) * maskSize) / DISPLAY_GRID_SIZE),
      );
      let active = false;
      for (let y = startY; y < endY && !active; y += 1) {
        const rowOffset = y * maskSize;
        for (let x = startX; x < endX; x += 1) {
          if (mask[rowOffset + x] > 0.5) {
            active = true;
            break;
          }
        }
      }
      grid[gridY * DISPLAY_GRID_SIZE + gridX] = active ? 1 : 0;
    }
  }

  const rectangles: OverlayRect[] = [];
  let previousRow = new Map<string, number>();
  for (let y = 0; y < DISPLAY_GRID_SIZE; y += 1) {
    const currentRow = new Map<string, number>();
    let x = 0;
    while (x < DISPLAY_GRID_SIZE) {
      if (grid[y * DISPLAY_GRID_SIZE + x] === 0) {
        x += 1;
        continue;
      }

      const startX = x;
      while (
        x + 1 < DISPLAY_GRID_SIZE &&
        grid[y * DISPLAY_GRID_SIZE + x + 1] === 1
      ) {
        x += 1;
      }
      const width = x - startX + 1;
      const key = `${startX}:${width}`;
      const previousIndex = previousRow.get(key);
      if (previousIndex !== undefined) {
        rectangles[previousIndex].height += 1;
        currentRow.set(key, previousIndex);
      } else {
        rectangles.push({ x: startX, y, width, height: 1 });
        currentRow.set(key, rectangles.length - 1);
      }
      x += 1;
    }
    previousRow = currentRow;
  }
  return rectangles;
}

export function LesionMaskOverlay({
  imageUri,
  mask,
  maskSize,
  showMask,
  onShowMaskChange,
  overlayColor = "rgba(20, 125, 114, 0.42)",
  imageWidth,
  imageHeight,
  maskCoversCenterSquare = true,
  originalLabel,
  maskLabel,
  unavailableLabel,
  imageAccessibilityLabel,
}: LesionMaskOverlayProps): React.JSX.Element {
  const [containerSize, setContainerSize] = useState<ContainerSize>({
    width: 0,
    height: 0,
  });
  const [resolvedImageSize, setResolvedImageSize] = useState<ImageSize | null>(
    imageWidth && imageHeight
      ? { width: imageWidth, height: imageHeight }
      : null,
  );
  const validMask = isValidMask(mask, maskSize);
  const rectangles = useMemo(
    () => (validMask ? createOverlayRects(mask, maskSize) : []),
    [mask, maskSize, validMask],
  );
  // Match Image.resizeMode="contain", then align the model's center-square crop.
  const imageLayout =
    resolvedImageSize &&
    resolvedImageSize.width > 0 &&
    resolvedImageSize.height > 0 &&
    containerSize.width > 0 &&
    containerSize.height > 0
      ? (() => {
          const scale = Math.min(
            containerSize.width / resolvedImageSize.width,
            containerSize.height / resolvedImageSize.height,
          );
          const width = resolvedImageSize.width * scale;
          const height = resolvedImageSize.height * scale;
          return {
            left: (containerSize.width - width) / 2,
            top: (containerSize.height - height) / 2,
            width,
            height,
          };
        })()
      : null;
  const maskLayout =
    imageLayout && resolvedImageSize && maskCoversCenterSquare
      ? (() => {
          const scale = imageLayout.width / resolvedImageSize.width;
          const side =
            Math.min(resolvedImageSize.width, resolvedImageSize.height) * scale;
          return {
            left: imageLayout.left + (imageLayout.width - side) / 2,
            top: imageLayout.top + (imageLayout.height - side) / 2,
            width: side,
            height: side,
          };
        })()
      : imageLayout;

  useEffect(() => {
    if (imageWidth && imageHeight && imageWidth > 0 && imageHeight > 0) {
      setResolvedImageSize({ width: imageWidth, height: imageHeight });
      return;
    }

    let active = true;
    Image.getSize(
      imageUri,
      (width, height) => {
        if (active && width > 0 && height > 0) {
          setResolvedImageSize({ width, height });
        }
      },
      (error: unknown) => {
        console.warn("Could not read the screening image dimensions:", error);
        if (active) {
          setResolvedImageSize(null);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [imageHeight, imageUri, imageWidth]);

  const onLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setContainerSize({ width, height });
  };

  const displayMask = showMask && validMask && maskLayout !== null;

  return (
    <View style={styles.card}>
      <View style={styles.togglePill}>
        <ToggleButton
          label={originalLabel}
          selected={!showMask}
          onPress={() => onShowMaskChange(false)}
        />
        <ToggleButton
          label={maskLabel}
          selected={showMask}
          disabled={!validMask}
          onPress={() => onShowMaskChange(true)}
        />
      </View>
      <View
        onLayout={onLayout}
        style={styles.imageViewport}
        accessibilityLabel={imageAccessibilityLabel}
      >
        <Image
          source={{ uri: imageUri }}
          style={StyleSheet.absoluteFill}
          resizeMode="contain"
          accessible={false}
        />
        {displayMask && maskLayout && (
          <View
            pointerEvents="none"
            style={[
              styles.maskLayer,
              {
                left: maskLayout.left,
                top: maskLayout.top,
                width: maskLayout.width,
                height: maskLayout.height,
              },
            ]}
            accessible={false}
          >
            {rectangles.map((rectangle, index) => (
              <View
                key={`${rectangle.x}-${rectangle.y}-${index}`}
                style={[
                  styles.maskCell,
                  {
                    left: (rectangle.x / DISPLAY_GRID_SIZE) * maskLayout.width,
                    top: (rectangle.y / DISPLAY_GRID_SIZE) * maskLayout.height,
                    width:
                      (rectangle.width / DISPLAY_GRID_SIZE) * maskLayout.width,
                    height:
                      (rectangle.height / DISPLAY_GRID_SIZE) *
                      maskLayout.height,
                    backgroundColor: overlayColor,
                  },
                ]}
              />
            ))}
          </View>
        )}
        {showMask && !validMask && (
          <View style={styles.unavailableBadge}>
            <Text style={styles.unavailableText}>{unavailableLabel}</Text>
          </View>
        )}
        {showMask && validMask && !imageLayout && (
          <View style={styles.unavailableBadge}>
            <Text style={styles.unavailableText}>{unavailableLabel}</Text>
          </View>
        )}
      </View>
      {showMask && !validMask && (
        <Text style={styles.helperText}>{unavailableLabel}</Text>
      )}
    </View>
  );
}

interface ToggleButtonProps {
  label: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}

function ToggleButton({
  label,
  selected,
  disabled = false,
  onPress,
}: ToggleButtonProps): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.toggleButton,
        selected && styles.toggleButtonSelected,
        disabled && styles.toggleButtonDisabled,
        pressed && !disabled && styles.togglePressed,
      ]}
    >
      <Text
        style={[
          styles.toggleText,
          selected && styles.toggleTextSelected,
          disabled && styles.toggleTextDisabled,
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 12,
    borderWidth: 1,
    borderColor: "#DFEAE6",
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  togglePill: {
    minHeight: 54,
    marginBottom: 10,
    padding: 3,
    flexDirection: "row",
    borderRadius: 18,
    backgroundColor: "#E7F0ED",
  },
  toggleButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
  },
  toggleButtonSelected: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#173A36",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 3,
    elevation: 1,
  },
  toggleButtonDisabled: {
    opacity: 0.55,
  },
  togglePressed: {
    opacity: 0.75,
  },
  toggleText: {
    color: "#607772",
    fontSize: 12,
    fontWeight: "700",
  },
  toggleTextSelected: {
    color: "#147D72",
  },
  toggleTextDisabled: {
    color: "#748681",
  },
  imageViewport: {
    height: 270,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "#173A36",
  },
  maskLayer: {
    position: "absolute",
    overflow: "hidden",
  },
  maskCell: {
    position: "absolute",
  },
  unavailableBadge: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "rgba(23,58,54,0.82)",
  },
  unavailableText: {
    color: "#FFFFFF",
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  helperText: {
    marginTop: 8,
    color: "#785521",
    fontSize: 11,
    lineHeight: 16,
  },
});
