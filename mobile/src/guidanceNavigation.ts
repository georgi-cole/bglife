import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { GuidanceDestination } from "../../src/lifeGuidance.ts";
import type { Screens } from "./game";

export function openGuidance(navigation: Pick<NativeStackNavigationProp<Screens>, "navigate" | "popTo">, destination: GuidanceDestination) {
  switch (destination) {
    case "hospital": case "adoption": navigation.navigate("Activities", { category: destination }); break;
    case "bank": navigation.navigate("Assets", { page: { kind: "funds" } }); break;
    case "housing": navigation.navigate("Assets", { page: { kind: "property" } }); break;
    case "journal": navigation.popTo("Journal"); break;
    case "justice": navigation.navigate("Justice"); break;
    case "workplace": navigation.navigate("Occupation", { section: "work" }); break;
    default: navigation.navigate("Occupation", { section: "career", panel: destination });
  }
}
