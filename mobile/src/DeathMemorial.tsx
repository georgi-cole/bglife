import { useEffect, useState } from "react";
import { Canvas, LinearGradient, Path, vec } from "@shopify/react-native-skia";
import { AccessibilityInfo, Animated, ImageBackground, StyleSheet, Text, View } from "react-native";
import type { Death } from "../../src/mortality.ts";
import type { Language } from "../../src/sessionCodec.ts";
import type { Text as Copy } from "../../src/engine.ts";
import { editorialSerif, ageLabel, translation } from "./ui";

const hillside = require("../../public/art/home-stara-planina.webp");

export const memorialColor = {
  paper: "#261016", panel: "#381820", rule: "#73414A",
  title: "#FFE9DD", muted: "#E5BCB4", accent: "#F5AB9C",
} as const;

function Headstone() {
  const stone = "M33 115V63a39 39 0 0 1 78 0v52Z";
  return <Canvas accessible={false} style={styles.art}>
    <Path path="M27 115V64a45 45 0 0 1 90 0v51Z" color="#110B10" />
    <Path path={stone}>
      <LinearGradient start={vec(32, 20)} end={vec(110, 115)} colors={["#9E6468", "#613940", "#36212A"]} />
    </Path>
    <Path path={stone} color="#E19B8A" style="stroke" strokeWidth={1} />
    <Path path="M42 110V64a30 30 0 0 1 60 0v46M54 84H90M61 94H83M72 48V70M65 56H79"
      color="#EAC0AA" opacity={0.78} style="stroke" strokeWidth={1.2} strokeCap="round" />
    <Path path="M22 114H122L132 125H12Z" color="#21141B" />
    <Path path="M22 115H122M9 126H135" color="#B67772" style="stroke" strokeWidth={1} />
  </Canvas>;
}

export function DeathMemorial({ name, death, place, cause, language }: {
  name: Copy; death: Death; place: Copy; cause: Copy; language: Language;
}) {
  const [reveal] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active || reduced) return;
      reveal.setValue(0);
      Animated.timing(reveal, { toValue: 1, duration: 720, useNativeDriver: true }).start();
    }).catch(() => {});
    return () => { active = false; reveal.stopAnimation(); };
  }, [reveal]);
  return <View style={styles.memorial} testID="death-memorial">
    <ImageBackground source={hillside} resizeMode="cover" accessible={false} style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
    </ImageBackground>
    <Animated.View style={[styles.inscription,
      { opacity: reveal, transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      <Headstone />
      <Text style={styles.label}>{translation(language, "В памет на", "In memory of")}</Text>
      <Text style={styles.name} accessibilityRole="header">{name[language]}</Text>
      <Text style={styles.detail}>{ageLabel(death.age, language)} · {place[language]}</Text>
      <Text style={styles.cause} testID="death-cause">{cause[language]}</Text>
    </Animated.View>
  </View>;
}

const styles = StyleSheet.create({
  memorial: { overflow: "hidden", borderWidth: 1, borderRadius: 18,
    borderColor: memorialColor.rule, backgroundColor: memorialColor.panel, paddingHorizontal: 18, paddingTop: 4, paddingBottom: 18 },
  inscription: { alignItems: "center", gap: 5 },
  shade: { backgroundColor: "#4D141EDB" },
  art: { width: 144, height: 132, marginBottom: 2 },
  label: { color: memorialColor.accent, fontSize: 14, fontWeight: "700" },
  name: { color: memorialColor.title, fontFamily: editorialSerif, fontSize: 30, lineHeight: 36, fontWeight: "700", textAlign: "center" },
  detail: { color: memorialColor.muted, fontSize: 15, lineHeight: 21, textAlign: "center" },
  cause: { color: memorialColor.title, fontSize: 15, lineHeight: 21, textAlign: "center", marginTop: 5 },
});
