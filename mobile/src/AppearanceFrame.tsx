import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { gameColor as color } from "./ui";

export function AppearanceFrame({ preview, footer, children, testID, scrollTestID }: {
  preview: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  testID?: string;
  scrollTestID?: string;
}) {
  return (
    <View style={styles.frame} testID={testID}>
      <View style={styles.preview}>{preview}</View>
      <ScrollView testID={scrollTestID} style={styles.scroll} contentContainerStyle={styles.content}>
        {children}
      </ScrollView>
      {footer && <View style={styles.footer}>{footer}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, backgroundColor: color.paper, alignItems: "center" },
  preview: { width: "100%", maxWidth: 560, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  scroll: { flex: 1, alignSelf: "stretch" },
  content: { width: "100%", maxWidth: 560, alignSelf: "center", paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  footer: {
    width: "100%", maxWidth: 560, gap: 8, paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: color.paper, borderTopColor: color.line, borderTopWidth: StyleSheet.hairlineWidth,
  },
});
