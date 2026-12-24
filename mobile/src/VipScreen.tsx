import { useState } from "react";
import { Image, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { SafeAreaView } from "react-native-safe-area-context";
import { Canvas, Fill, LinearGradient, vec } from "@shopify/react-native-skia";
import { gameName } from "../../src/brand.ts";
import { doPremiumAction, type GameState } from "../../src/engine.ts";
import { archiveLifeSlot, forkBirthdayChoices, forkDecisionChoices, moveLifeSlot, vipSlots, type VipSlot } from "../../src/premiumLives.ts";
import { getLifeAvatarLook } from "../../src/premiumLooks.ts";
import type { Session } from "../../src/sessionCodec.ts";
import { checkpointLabel, createVipBranch, isVipOrigin, isVipStyle, vipCopy, vipOptions, vipOrigins, vipSectionIds, vipSections, vipStyle,
  type VipBranch, type VipOrigin, type VipSection } from "../../src/vipHub.ts";
import { Avatar } from "./Avatar";
import { GameSheet, SheetOption, SheetText } from "./GameSheet";
import { LifeIcon, type LifeIconName } from "./LifeIcon";
import { useGame, type Screens } from "./game";
import { editorialSerif, ageLabel, Button, lifeName, money, town, translation } from "./ui";

const ink = "#F5E8CD";
const muted = "#BFCCBE";
const brass = "#EDCA8D";
const paper = "#0D1C16";
const sectionIcons: Record<VipSection, LifeIconName> = { lives: "journal", family: "people", style: "appearance" };
const originIcons: Record<VipOrigin, LifeIconName> = { studio: "pencil", relocation: "place", sports: "activity" };
const originColor: Record<VipOrigin, string> = { studio: "#CB9B73", relocation: "#95C8C0", sports: "#B7C685" };
const art = require("../../public/art/store/vip.webp");
type Sheet = { kind: "branch"; choice?: VipBranch; target?: VipSlot }
  | { kind: "archive"; id: VipSlot; life: GameState }
  | { kind: "family"; id: string };

function Portrait({ life, size }: { life: GameState | null; size: number }) {
  return <View style={[styles.portrait, { width: size, height: size }, !life && styles.emptyPortrait]}>
    {life ? <Avatar look={getLifeAvatarLook(life)} size={size - 2} />
      : <Text style={styles.plus}>+</Text>}
  </View>;
}

export function VipScreen({ navigation, initialAction }: {
  navigation: NativeStackScreenProps<Screens, "Premium">["navigation"]; initialAction?: string;
}) {
  const { session, updateSession, language, saving, premiumOwned } = useGame();
  const focused = useIsFocused();
  const owned = premiumOwned.includes("vip");
  const [section, setSection] = useState<VipSection>(initialAction ? isVipStyle(initialAction) ? "style" : "family" : "lives");
  const [sheet, setSheet] = useState<Sheet | undefined>(() => initialAction && !isVipStyle(initialAction) ? {kind:"family", id:initialAction} : undefined);
  const [receipt, setReceipt] = useState<string>();
  const life = session.life;
  const slots = vipSlots(session);
  const free = slots.filter(slot => !slot.active && !slot.life);
  const filled = slots.filter(slot => slot.life).length;
  const birthdays = forkBirthdayChoices(session);
  const decisions = forkDecisionChoices(session);
  const canBranch = free.length > 0 && (birthdays.length > 0 || decisions.length > 0);
  const { family, event, origin, originLabel, style, blocked } = vipOptions(life);
  const familyAction = sheet?.kind === "family" ? family.find(action => action.id === sheet.id) : undefined;
  const familyBlock = familyAction?.disabled ?? blocked;
  const destination = sheet?.kind === "branch" ? free.find(slot => slot.id === sheet.target)?.id ?? free[0]?.id : undefined;
  const t = (bg: string, en: string) => translation(language, bg, en);
  const slotLabel = (id: VipSlot) => t("Място ", "Slot ") + (id + 1);
  const openJournal = () => navigation.popTo("Journal");
  const closeSheet = () => setSheet(undefined);
  const openSheet = (next: Sheet) => { setReceipt(undefined); setSheet(next); };

  async function saveSlots(update: (current: Session) => Session) {
    let updated = false;
    const saved = await updateSession(current => {
      if (current !== session) return current;
      const next = update(current);
      updated = next !== current;
      return next;
    }, false);
    return saved && updated;
  }

  async function switchTo(id: VipSlot) {
    if (await saveSlots(current => moveLifeSlot(current, id))) openJournal();
    else setReceipt(vipCopy.unavailable[language]);
  }

  async function archive(id: VipSlot, character: GameState) {
    const saved = await saveSlots(current => vipSlots(current).find(slot => slot.id === id)?.life === character
      ? archiveLifeSlot(current, id) : current);
    closeSheet();
    setReceipt((saved ? vipCopy.archived : vipCopy.unavailable)[language]);
  }

  async function fork(choice: VipBranch, id: VipSlot) {
    const saved = await saveSlots(current => createVipBranch(current, choice, id));
    closeSheet();
    if (saved) openJournal();
    else setReceipt(vipCopy.unavailable[language]);
  }

  async function apply(id: string) {
    let result: string | undefined;
    const saved = await updateSession(current => {
      if (current.life !== life) return current;
      const next = doPremiumAction(life, "vip", id, premiumOwned, undefined, life.age);
      if (next === life) return current;
      const entry = next.history.slice(life.history.length).find(entry => entry.kind === "action");
      if (entry) result = (isVipStyle(id) ? vipCopy.changed[language] : entry.text[language])
        + (entry.cashDelta ? " · " + (entry.cashDelta > 0 ? "+" : "") + money(entry.cashDelta, language) : "");
      return { ...current, life: next };
    });
    closeSheet();
    setReceipt(saved && result ? result : vipCopy.unavailable[language]);
  }

  function renderSlot({ id, life: character, active }: (typeof slots)[number]) {
    const archiveAllowed = character && (!active || character.finished);
    return <View style={[styles.slot, active ? styles.current : styles.inactive]} key={id} testID={"vip-slot-" + id}>
      <View style={[styles.slotMeta, archiveAllowed && styles.reserveArchive]}>
        {active && character && <View style={styles.currentDot}/>}
        <Text style={[styles.hint, active && styles.brass]}>{active && character ? vipCopy.current[language] : slotLabel(id)}</Text>
      </View>
      {archiveAllowed && <Pressable style={styles.archive} testID={"vip-archive-" + id} accessibilityRole="button"
        accessibilityLabel={vipCopy.archive[language] + " · " + lifeName(character, language)} disabled={saving}
        onPress={() => openSheet({kind:"archive", id, life:character})}>
        <LifeIcon name="book" size={14} tint={brass}/>
        <Text style={styles.archiveLabel}>{vipCopy.archive[language]}</Text>
      </Pressable>}
      <View style={[styles.person, !active && styles.smallPerson]}>
        <Portrait life={character} size={active ? 52 : 35}/>
        <View style={styles.flex}>
          <Text style={active ? styles.currentName : styles.slotName}>{character ? lifeName(character, language) : vipCopy.empty[language]}</Text>
          {character && <Text style={styles.hint}>{ageLabel(character.age, language)} · {character.finished ? vipCopy.ended[language] : town(character.city, language)}</Text>}
        </View>
      </View>
      <Button label={character ? active ? (character.finished ? vipCopy.epilogue : vipCopy.continue)[language]
        : t("Играй този живот", "Play this life") : vipCopy.newLife[language]}
        testID={(character ? active ? "vip-current-" : "vip-switch-" : "vip-new-") + id}
        disabled={saving} style={active ? styles.primary : styles.slotButton} labelStyle={active ? styles.primaryLabel : styles.slotLink}
        onPress={() => {
          if (!character) navigation.navigate("NewLife", {vipSlot:id});
          else if (active) openJournal();
          else void switchTo(id);
        }} />
    </View>;
  }

  return <SafeAreaView style={styles.page} edges={["top", "bottom"]} testID="premium-vip">
    {focused && <StatusBar barStyle="light-content"/>}
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.hero}>
        <Image source={art} style={styles.art} resizeMode="cover" accessible={false} />
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Fill><LinearGradient start={vec(285, -25)} end={vec(25, 218)}
            colors={["#11251B00", "#11251B84", "#11251B"]} positions={[0, .39, .87]}/></Fill>
        </Canvas>
        <View style={styles.inset} pointerEvents="none" />
        <Pressable style={styles.back} accessibilityRole="button" accessibilityLabel={t("Назад", "Back")} onPress={() => navigation.goBack()}>
          <View style={styles.backArrow}><LifeIcon name="chevron" size={20} tint={ink}/></View>
        </Pressable>
        <View style={styles.heroCopy}>
          <Text accessibilityRole="header" style={styles.title}>{gameName[language]} <Text style={styles.brass}>VIP</Text></Text>
          <Text style={styles.heroText}>{vipCopy.headline[language]}</Text>
          {!owned && <Button label={t("Към магазина", "View in Store")} testID="premium-open-store"
            style={styles.primary} labelStyle={styles.primaryLabel} onPress={() => navigation.navigate("StoreProduct", {id:"vip", fromPremium:true})} />}
        </View>
      </View>
      {owned && <>
        <View style={styles.tabs}>
          {vipSectionIds.map(id => <Pressable accessibilityRole="tab" accessibilityState={{selected:section === id}}
            testID={"vip-section-" + id} key={id}
            style={[styles.tab, section === id && styles.selectedTab]} onPress={() => { setSection(id); setReceipt(undefined); }}>
            <LifeIcon name={sectionIcons[id]} size={16} tint={section === id ? brass : muted}/>
            <Text style={[styles.tabLabel, section === id && styles.brass]}>{vipSections[id][language]}</Text>
          </Pressable>)}
        </View>
        {receipt && <View style={styles.receipt}><LifeIcon name="journal" size={18} tint={brass}/>
          <Text accessibilityLiveRegion="polite" style={styles.receiptText}>{receipt}</Text>
        </View>}
        {section === "lives" && <View style={styles.section}>
          <View style={styles.sectionHead}><Text accessibilityRole="header" style={styles.heading}>{t("Твоите животи", "Your lives")}</Text>
            <Text style={styles.hint}>{filled}{t(" от 3 заети", " of 3 used")}</Text></View>
          {slots.filter(slot => slot.active).map(renderSlot)}
          <View style={styles.slots}>{slots.filter(slot => !slot.active).map(renderSlot)}</View>
          <Pressable accessibilityRole="button" accessibilityState={{disabled:!canBranch || saving}}
            testID="vip-branch" disabled={!canBranch || saving} style={styles.branch} onPress={() => openSheet({kind:"branch"})}>
            <View style={styles.branchIcon}><LifeIcon name="separate" size={22} tint={brass}/></View>
            <View style={styles.flex}><Text style={styles.branchTitle}>{vipCopy.branch[language]}</Text>
              <Text style={styles.hint}>{(canBranch ? vipCopy.branchDetail : free.length ? vipCopy.branchTooEarly : vipCopy.branchFull)[language]}</Text></View>
            {canBranch && <LifeIcon name="chevron" size={17} tint={brass}/>}
          </Pressable>
        </View>}
        {section === "family" && <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>{vipCopy.family[language]}</Text>
          {!origin && <Text style={styles.detail}>{(family.length ? vipCopy.familyIntro : vipCopy.familyLate)[language]}</Text>}
          {origin && <View style={styles.origin}>
            <LifeIcon name={originIcons[origin]} size={25} tint={originColor[origin]}/>
            <View style={styles.flex}><Text style={styles.slotName}>{originLabel?.[language]}</Text><Text style={styles.detail}>{vipOrigins[origin][language]}</Text></View>
          </View>}
          {event && <View style={styles.event}><Text style={styles.slotName}>{event.title[language]}</Text><Text style={styles.detail}>{event.detail[language]}</Text></View>}
          {origin && !event && family.length > 0 && <Text style={styles.slotName}>{vipCopy.familyDecision[language]}</Text>}
          {family.map(action => {
            const id = action.id;
            const option = isVipOrigin(id) ? id : undefined;
            return <Pressable key={id} accessibilityRole="button" disabled={saving} testID={"premium-action-" + id}
              style={[styles.familyAction, option && {borderLeftColor:originColor[option]}]} onPress={() => openSheet({kind:"family", id})}>
              <LifeIcon name={option ? originIcons[option] : "pencil"} size={22} tint={option ? originColor[option] : brass}/>
              <View style={styles.flex}><Text style={styles.slotName}>{action.label[language]}</Text>
                {option && <Text style={styles.hint}>{vipOrigins[option][language]}</Text>}</View>
              <LifeIcon name="chevron" size={17} tint={brass}/>
            </Pressable>;
          })}
        </View>}
        {section === "style" && <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>{vipCopy.style[language]}</Text>
          {blocked && <Text style={styles.detail}>{blocked[language]}</Text>}
          <View style={styles.slots}>{style.map(action => {
            if (!isVipStyle(action.id)) return null;
            const {key, detail} = vipStyle[action.id];
            const on = Boolean(life.premium?.vip?.[key]);
            const disabled = saving || Boolean(blocked ?? action.disabled);
            return <Pressable key={key} accessibilityRole="switch" accessibilityState={{checked:on, disabled}}
              accessibilityLabel={action.label[language]} accessibilityHint={detail[language]} testID={"premium-action-" + action.id}
              style={[styles.styleTile, on && styles.styleSelected]} disabled={disabled} onPress={() => void apply(action.id)}>
              <View style={[styles.stylePreview, key === "theme" ? styles.themePreview : styles.framePreview]}>
                {key === "theme" ? <View style={styles.book}>
                  <LifeIcon name="journal" size={23} tint="#E8BDEB"/><View style={styles.bookLine}/><View style={[styles.bookLine, styles.bookShort]}/>
                </View> : <View style={styles.frame}><Avatar look={getLifeAvatarLook(life)} size={50}/></View>}
              </View>
              <View style={styles.styleCopy}>
                <View style={styles.styleLabel}><Text style={[styles.slotName, styles.flex]}>{action.label[language]}</Text>
                  <View style={[styles.switchTrack, on && styles.switchTrackOn]}><View style={[styles.switchKnob, on && styles.switchKnobOn]}/></View></View>
                <Text style={styles.hint}>{detail[language]}</Text>
              </View>
            </Pressable>;
          })}</View>
        </View>}
      </>}
    </ScrollView>
    {owned && familyAction && <GameSheet title={familyAction.label[language]} icon="people" tone="jade" onClose={closeSheet}
      closeLabel={t("Затвори", "Close")} saving={saving}>
      {isVipOrigin(familyAction.id) && <SheetText>{vipOrigins[familyAction.id][language]}</SheetText>}
      {familyAction.detail && <SheetText>{familyAction.detail[language]}</SheetText>}
      {familyBlock && <SheetText>{familyBlock[language]}</SheetText>}
      <SheetOption tone="jade" primary label={t("Потвърди", "Confirm")} icon="check" disabled={saving || Boolean(familyBlock)}
        onPress={() => void apply(familyAction.id)}/>
    </GameSheet>}
    {owned && sheet?.kind === "archive" && <GameSheet title={vipCopy.archive[language]} meta={lifeName(sheet.life, language)}
      icon="book" tone="jade" onClose={closeSheet} closeLabel={t("Отказ", "Cancel")} closeID={"vip-cancel-archive-" + sheet.id} saving={saving}>
      <SheetText>{vipCopy.archiveDetail[language]}</SheetText>
      <SheetOption tone="jade" primary label={t("Потвърди преместването", "Confirm move to album")}
        testID={"vip-confirm-archive-" + sheet.id} disabled={saving} onPress={() => void archive(sheet.id, sheet.life)}/>
    </GameSheet>}
    {owned && sheet?.kind === "branch" && <GameSheet title={vipCopy.branch[language]} icon="separate" tone="jade" onClose={closeSheet}
      closeLabel={t("Затвори", "Close")} saving={saving} testID="vip-branch-sheet">
      <SheetText>{vipCopy.branchCopy[language]}</SheetText>
      {birthdays.length > 0 && <Text style={styles.slotName}>{vipCopy.earlierBirthdays[language]}</Text>}
      {birthdays.map(birthday => <SheetOption key={birthday} label={ageLabel(birthday, language)} tone="jade"
        primary={sheet.choice && "birthday" in sheet.choice && sheet.choice.birthday === birthday}
        testID={"vip-fork-" + birthday} disabled={saving} onPress={() => setSheet({...sheet, choice:{birthday}})}/>)}
      {decisions.length > 0 && <Text style={styles.slotName}>{vipCopy.earlierDecisions[language]}</Text>}
      {decisions.map(checkpoint => <SheetOption key={checkpoint.index + "-" + checkpoint.kind}
        label={checkpointLabel[checkpoint.kind][language] + " · " + ageLabel(checkpoint.age, language)} tone="jade"
        primary={sheet.choice && "checkpoint" in sheet.choice && sheet.choice.checkpoint.index === checkpoint.index && sheet.choice.checkpoint.kind === checkpoint.kind}
        testID={"vip-fork-point-" + checkpoint.index} disabled={saving} onPress={() => setSheet({...sheet, choice:{checkpoint}})}/>)}
      {free.length > 0 && <Text style={styles.slotName}>{vipCopy.branchSlot[language]}</Text>}
      {free.map(slot => <SheetOption key={slot.id} label={slotLabel(slot.id)} tone="jade"
        primary={destination === slot.id} disabled={saving} onPress={() => setSheet({...sheet, target:slot.id})}/>)}
      <SheetOption label={vipCopy.branchSave[language]} tone="gold" primary icon="check" testID="vip-confirm-fork"
        disabled={saving || !sheet.choice || destination === undefined} onPress={() => {
          if (sheet.choice && destination !== undefined) void fork(sheet.choice, destination);
        }}/>
    </GameSheet>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  scroll: { width: "100%", maxWidth: 720, alignSelf: "center", paddingHorizontal: 13, paddingTop: 7, paddingBottom: 21, gap: 11 },
  hero: { minHeight: 208, overflow: "hidden", justifyContent: "space-between", alignItems: "flex-start", gap: 23, padding: 14,
    borderRadius: 12, borderWidth: 1, borderColor: "#9E895E", backgroundColor: "#213B30" },
  art: { position: "absolute", left: 0, right: 0, top: 0, width: "100%", height: "100%" },
  inset: { position: "absolute", left: 4, right: 4, top: 4, bottom: 4, borderRadius: 8, borderWidth: 1, borderColor: "#CFAC7059" },
  back: { height: 44, width: 44, alignItems: "center", justifyContent: "center", borderRadius: 10,
    backgroundColor: "#162C23", borderWidth: 1, borderColor: "#9E895E" },
  backArrow: { transform: [{rotate:"180deg"}] },
  heroCopy: { gap: 5, alignItems: "flex-start" },
  title: { color: ink, fontFamily: editorialSerif, fontSize: 41, fontWeight: "700", letterSpacing: -1.5 },
  heroText: { maxWidth: 265, color: "#F0E3CA", fontSize: 14, lineHeight: 20 },
  brass: { color: brass },
  tabs: { flexDirection: "row", borderBottomWidth: 1, borderColor: "#506D5A" },
  tab: { flex: 1, minHeight: 45, paddingHorizontal: 2, alignItems: "center", justifyContent: "center", gap: 5,
    flexDirection: "row", borderBottomWidth: 2, borderColor: "transparent" },
  selectedTab: { borderColor: brass, backgroundColor: "#29372A" },
  tabLabel: { color: muted, fontSize: 12, fontWeight: "700", flexShrink: 1 },
  section: { gap: 8 },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  heading: { color: ink, fontFamily: editorialSerif, fontSize: 24, fontWeight: "700", flexShrink: 1 },
  hint: { color: muted, fontSize: 12, lineHeight: 17 },
  detail: { color: muted, fontSize: 14, lineHeight: 20 },
  slots: { flexDirection: "row", gap: 8 },
  slot: { padding: 10, gap: 5, borderWidth: 1, borderRadius: 9, backgroundColor: "#1C3328", borderColor: "#496354" },
  current: { backgroundColor: "#344B3B", borderColor: "#B59760" },
  inactive: { flex: 1, minWidth: 0 },
  slotMeta: { flexDirection: "row", minHeight: 21, alignItems: "center", gap: 5 },
  reserveArchive: { paddingRight: 60 },
  currentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: brass },
  archive: { position: "absolute", right: 2, top: 0, minWidth: 44, minHeight: 44, zIndex: 1, alignItems: "center", justifyContent: "center",
    flexDirection: "row", gap: 3, paddingHorizontal: 3 },
  archiveLabel: { color: brass, fontSize: 10, fontWeight: "700" },
  person: { flexDirection: "row", gap: 9, paddingVertical: 3, alignItems: "center" },
  smallPerson: { flex: 1, gap: 6 },
  flex: { flex: 1, minWidth: 0 },
  portrait: { alignItems: "center", justifyContent: "center", borderRadius: 30, overflow: "hidden", backgroundColor: "#14291F",
    borderWidth: 1, borderColor: "#B19761" },
  emptyPortrait: { borderStyle: "dashed" },
  plus: { color: brass, fontSize: 25, lineHeight: 30 },
  currentName: { color: ink, fontFamily: editorialSerif, fontSize: 21, fontWeight: "700" },
  slotName: { color: ink, fontSize: 14, fontWeight: "800", lineHeight: 19 },
  primary: { backgroundColor: "#E8C389", borderColor: "#F3D4A0", alignSelf: "flex-start", marginTop: 3, minHeight: 44 },
  primaryLabel: { color: "#281F13", fontSize: 14 },
  slotButton: { backgroundColor: "transparent", borderColor: "transparent", paddingHorizontal: 0, alignItems: "flex-start", minHeight: 44 },
  slotLink: { color: brass, fontSize: 12 },
  branch: { backgroundColor: "#1B3327", flexDirection: "row", alignItems: "center", gap: 9, padding: 10, marginTop: 4,
    borderColor: "#577157", borderTopWidth: 1, borderBottomWidth: 1 },
  branchIcon: { alignItems: "center", justifyContent: "center", width: 38, height: 38, borderRadius: 19, borderColor: "#A38D60", borderWidth: 1 },
  branchTitle: { color: brass, fontFamily: editorialSerif, fontSize: 20, fontWeight: "700", marginBottom: 2 },
  origin: { flexDirection: "row", alignItems: "center", gap: 11, padding: 11, borderLeftWidth: 2, borderColor: "#A48F65", backgroundColor: "#243D2E" },
  event: { gap: 4, padding: 11, backgroundColor: "#1A3329", borderLeftWidth: 2, borderColor: "#8DB39A" },
  familyAction: { padding: 11, gap: 8, flexDirection: "row", alignItems: "center", minHeight: 47, backgroundColor: "#21382D",
    borderWidth: 1, borderLeftWidth: 3, borderColor: "#526E5A", borderRadius: 6 },
  styleTile: { flex: 1, minWidth: 0, overflow: "hidden", borderWidth: 1, borderColor: "#4F6857", borderRadius: 8, backgroundColor: "#1C3328" },
  styleSelected: { borderColor: brass },
  stylePreview: { height: 91, alignItems: "center", justifyContent: "center", borderBottomWidth: 1, borderColor: "#7A735C" },
  themePreview: { backgroundColor: "#372A48" },
  framePreview: { backgroundColor: "#3A4632" },
  book: { borderLeftWidth: 4, borderWidth: 1, borderColor: "#AC87B6", borderRadius: 5, padding: 7, gap: 4, width: 52,
    backgroundColor: "#2A2339", transform: [{rotate:"-9deg"}] },
  bookLine: { height: 1, backgroundColor: "#B994BF" },
  bookShort: { width: "65%" },
  frame: { borderRadius: 11, borderWidth: 3, borderColor: brass, overflow: "hidden", backgroundColor: "#203729" },
  styleCopy: { padding: 8, gap: 3 },
  styleLabel: { flexDirection: "row", alignItems: "flex-start", gap: 4 },
  switchTrack: { flexDirection: "row", alignItems: "center", width: 27, height: 16, borderRadius: 8, paddingHorizontal: 2, marginTop: 2,
    backgroundColor: "#0D2118", borderWidth: 1, borderColor: "#91A18D" },
  switchTrackOn: { backgroundColor: brass, justifyContent: "flex-end", borderColor: brass },
  switchKnob: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#BEC6B4" },
  switchKnobOn: { backgroundColor: "#213E2E" },
  receipt: { flexDirection: "row", alignItems: "center", gap: 7, padding: 10, backgroundColor: "#2B4837", borderLeftWidth: 2, borderColor: brass },
  receiptText: { flex: 1, color: ink, fontSize: 14, lineHeight: 19 },
});
