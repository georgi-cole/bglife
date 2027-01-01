import { reconcileSuccession } from "./succession.ts";
import { backupFilename, gameName } from "./brand.ts";
import { PremiumAgendaScreen } from "./PremiumAgendaScreen.tsx";
import React,{useCallback,useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore} from "react";
import {createRoot} from "react-dom/client";
import {choose,doAction,doJusticeAction,doLifeActivity,doPremiumAction,doMaternityReturn,doPregnancyAction,getPersonActivities,giveUp,nameNewborns,hasStartedLife,hasPendingStoryDecision,playYear,skipDecision,doPathAction,startCareerLife,type City,type GameState,type LifeActivityCategory,type LifeActivityOption,type Memory,type PregnancyAction} from "./engine.ts";
import {Album,Places} from "./Views.tsx";
import {Assets} from "./Assets.tsx";
import {Career, type CareerPanel} from "./Career.tsx";
import {ChoiceSheet} from "./ChoiceSheet.tsx";
import {pathReview} from "./pathReview.ts";
import {nextLifeAmbition} from "./lifeRecap.ts";
import {guidanceAction,type GuidanceDestination} from "./lifeGuidance.ts";
import {healthCareStatus} from "./lifeHealth.ts";
import {Workplace} from "./Workplace.tsx";
import {WorkDecisionDialog} from "./WorkDecisionDialog.tsx";
import {isSchoolAge} from "./lifePath.ts";
import {BirthNamingDialog} from "./BirthNamingDialog.tsx";
import {PregnancyDialog} from "./PregnancyDialog.tsx";
import {canEndPregnancy,pregnancyTurnLabel} from "./pregnancyTimeline.ts";
import type {SurnameSource} from "./reproduction.ts";
import {People} from "./People.tsx";
import {GameMark,PersonActionDialog,type PersonActionFlow} from "./PersonActionDialog.tsx";
import {personRelationship,type PeopleId} from "./peopleIdentity.ts";
import {getLifeActivityDefinition,lifeActivityOption} from "./lifeActivities.ts";
import {giftRecipient} from "./peopleMoney.ts";
import {Journal} from "./Journal.tsx";
import {LifeEpilogue} from "./LifeEpilogue.tsx";
import {More,StatsBars} from "./More.tsx";
import {JusticeScreen} from "./JusticeScreen.tsx";
import {hasCourtDecision,inCustody,justiceTitle} from "./justiceState.ts";
import {Icon,MenuTitle,NavigationButton,PlaySymbol,copy,lifeName,tabLabels,type Tab} from "./ui.tsx";
import {deserialize,initialLanguage,initialTrialVip,LANGUAGE_KEY,loadSession,persist,restoreSession,SAVE_KEY,serialize,VIP_TRIAL_KEY,type Session} from "./session.ts";
import "./style.css";
import { lifeCue, type AudioPreferences, type GameCue } from "./gameAudio.ts";
import { readAudioPreferences, saveAudioPreferences, useWebGameAudio } from "./webGameAudio.ts";
import { beginWebAnalyticsSession, readAnalyticsConsent, trackWebGameEvent, writeAnalyticsConsent } from "./gameAnalytics.ts";
import {HomeHub} from "./HomeHub.tsx";
import {BgHistory} from "./BgHistory.tsx";
import {historyTitle} from "./bgHistory.ts";
import {HowToPlay} from "./HowToPlay.tsx";
import { PremiumStore } from "./PremiumStore.tsx";
import { PremiumGameplayScreen } from "./PremiumGameplayScreen.tsx";
import { PremiumCareerDialog } from "./PremiumCareer.tsx";
import { isPremiumCareer, premiumWork, type PremiumCareerAction, type PremiumCareerId } from "./premiumCareers.ts";
import { VipScreen } from "./VipScreen.tsx";
import { createLifeInSlot, rewindBirthday, rewindLabel, rewindLife, rewindNotice, type VipSlot } from "./premiumLives.ts";
import { lifeNavigationCopy } from "./activityNavigation.ts";
import { randomLifeDraft, randomLifeLabel } from "./lifeProfile.ts";
import { isWebPremiumPlaytest, previewPremiumProducts } from "./premiumAccess.ts";
import type { PremiumProduct } from "./premiumModel.ts";
import { storeCopy, wardrobeProductFor, type StoreProductId } from "./premiumStore.ts";
import {AvatarCreator} from "./AvatarCreator.tsx";
import {CharacterHeader,CityBadge,FamilyTree,PlayerProfile} from "./PlayerProfile.tsx";
import type {NewLifeDraft} from "./lifeProfile.ts";
import {DecisionDialog} from "./DecisionDialog.tsx";
import {childhoodDecision,cityDecision,familyDecision,journalPrompt,weddingDecision} from "./journalDecisions.ts";
import { createWebContentLibrary } from "./content/webLibrary.ts";
import { setContentHistory } from "./content/runtime.ts";
import { CONTENT_REFRESH_INTERVAL } from "./content/remoteClient.ts";
import { contentContextForLife } from "./content/context.ts";
import { contentModuleSnapshot, subscribeContentModules } from "./content/modules.ts";
import { continueAsHeir, switchToHeir } from "./succession.ts";
import { NightActionDialog, NightLifeScreen } from "./NightLifeScreen.tsx";
import type { NightAct, NightSection } from "./nightLife.ts";
import { isAwakenedVampire } from "./premiumVampire.ts";

type Dialog="profile"|"family-tree"|"settings"|"replay"|"random-replay"|"rewind"|"guide"|"give-up"|"pregnancy-end"|null;
type Screen = "home" | "history" | "game" | "album" | "avatar" | "store" | "premium" | "agenda" | "justice";
const premiumPlaytest = isWebPremiumPlaytest();
const premiumOwned = premiumPlaytest ? previewPremiumProducts : [];
type MoreParent = "journal" | "people" | "places";
type LogPosition = {age: number; focus?: boolean; activityId?: string};

function lastLogPosition(life: GameState): LogPosition | null {
  return life.history.length ? {age: life.age} : null;
}

function scrollToLog(position: LogPosition) {
  const entry = position.activityId ? document.getElementById("life-event-" + position.age + "-" + position.activityId) : null;
  const heading = entry ?? document.getElementById("life-year-" + position.age);
  heading?.scrollIntoView({block:"start"});
  if(position.focus)heading?.focus({preventScroll:true});
}

function App(){
  const [first]=useState(loadSession),[session,setSession]=useState(first.session),[notice,setNotice]=useState(first.notice);
  const [contentLibrary]=useState(createWebContentLibrary);
  useSyncExternalStore(subscribeContentModules, contentModuleSnapshot);
  const [analyticsConsent,setAnalyticsConsent]=useState(readAnalyticsConsent);
  const [l,setLanguage]=useState(initialLanguage),[tab,setTab]=useState<Tab>("journal"),[dialog,setDialog]=useState<Dialog>(null);
  const [journalPerson,setJournalPerson]=useState<PeopleId>();
  const [screen,setScreen]=useState<Screen>("home");
  const [readingFinishedLife,setReadingFinishedLife]=useState<GameState|null>(null);
  const [audioPreferences,setAudioPreferences]=useState(readAudioPreferences);
  const playCue=useWebGameAudio(screen==="home",audioPreferences);
  const actionableLife=useRef<GameState|null>(null);
  const lastDecisionSound=useRef<string|null>(null);
  const [storeProduct,setStoreProduct]=useState<StoreProductId>();
  const [premiumAction, setPremiumAction] = useState<string>();
  const [premiumProduct, setPremiumProduct] = useState<PremiumProduct>("vip");
  const [careerAction, setCareerAction] = useState<PremiumCareerAction>();
  const [nightSection, setNightSection] = useState<NightSection>();
  const [nightAction, setNightAction] = useState<string>();
  const premiumOrigin = useRef<"store" | "game" | "home" | "agenda">("store");
  const newVipSlot = useRef<VipSlot | undefined>(undefined);
  const [homeIntro,setHomeIntro]=useState(()=>!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const finishHomeIntro=useCallback(()=>setHomeIntro(false),[]);
  const [vip,setVip]=useState(initialTrialVip);
  const [moreMenu,setMoreMenu]=useState<{category:LifeActivityCategory|null;parent:MoreParent;version:number;dating?:boolean}>({category:null,parent:"journal",version:0});
  const [assetStart,setAssetStart]=useState<"overview"|"funds"|"property">("overview");
  const [careerStart,setCareerStart]=useState<CareerPanel>();
  const [careerTrack,setCareerTrack]=useState<PremiumCareerId>();
  const [workTrack,setWorkTrack]=useState<PremiumCareerId>();
  const [careerReview,setCareerReview]=useState<{ id:string; life:GameState }>();
  const [placesFromCareer,setPlacesFromCareer]=useState(false);
  const [slideMenu,setSlideMenu]=useState(false);
  const [personAction,setPersonAction]=useState<PersonActionFlow|null>(null);
  const [cityPrompt,setCityPrompt]=useState<string|null>(null);
  const live=useRef(session),dialogRef=useRef<HTMLDialogElement>(null);
  const viewportRef=useRef<HTMLDivElement>(null);
  const mainRef=useRef<HTMLElement>(null);
  const focusScreen=useRef(false);
  const avatarOrigin=useRef<"home"|"game">("home");
  const storeOrigin=useRef<{screen:"home"|"profile"|"premium"}|{screen:"game";scroll:number}>({screen:"home"});
  const returnScroll=useRef<number|null>(null);
  const justiceOrigin=useRef<"journal"|"more">("journal");
  const endTarget=useRef<GameState|null>(null);
  const pregnancyEndTarget=useRef<GameState|null>(null);
  const rewindTarget=useRef<GameState|null>(null);
  const nextLogPosition=useRef<LogPosition|null>(null);
  const s=session.life,t=(bg:string,en:string)=>copy(l,bg,en);
  const awakened=isAwakenedVampire(s.premium?.vampire);
  const nightAvailable=awakened&&!s.finished&&premiumOwned.includes("vampire");
  const refreshContent=useCallback((force=false)=>contentLibrary.refresh(contentContextForLife(live.current.life),force),[contentLibrary]);
  useEffect(()=>{setContentHistory(session);},[session]);
  useEffect(()=>{void contentLibrary.refresh(contentContextForLife(s));},[contentLibrary,s.age,s.city,s.seed]);
  useEffect(()=>{
    function resume(){if(document.visibilityState==="visible")void contentLibrary.refresh(contentContextForLife(live.current.life));}
    window.addEventListener("online",resume);
    document.addEventListener("visibilitychange",resume);
    const timer=window.setInterval(resume,CONTENT_REFRESH_INTERVAL);
    return ()=>{window.clearInterval(timer);window.removeEventListener("online",resume);document.removeEventListener("visibilitychange",resume);};
  },[contentLibrary]);
  const labels=tabLabels(l,s.age);
  const pregnancyNotice=s.lifeSystems.reproduction.notice;
  const pregnancyTurn=pregnancyTurnLabel(s);
  const hospitalTurn=!pregnancyTurn&&!pregnancyNotice&&!s.lifeSystems.reproduction.naming
    &&!hasCourtDecision(s)&&healthCareStatus(s)?.urgent===true;
  const replayAmbition=dialog==="replay"&&s.finished ? nextLifeAmbition(s) : null;
  const menuDialog=dialog==="settings"||dialog==="guide";
  const showJournal=screen==="game"&&tab==="journal";
  const showMemorial=showJournal&&Boolean(s.death)&&readingFinishedLife!==s;
  const rewindAge=showJournal?rewindBirthday(s,premiumOwned):undefined;
  const showNav=screen==="game"&&!showMemorial&&(tab==="journal"||tab==="career"||tab==="workplace");
  const showDecision=showJournal&&!s.finished&&!dialog&&!personAction&&!nightAction&&!careerAction&&!pregnancyNotice&&!s.lifeSystems.reproduction.naming
    && !hospitalTurn && !hasCourtDecision(s) && !inCustody(s);
  const {workDecision, decision:pendingDecision, explicit:optional}=showDecision
    ? journalPrompt(s,cityPrompt) : {workDecision:null,decision:null,explicit:false};
  const dialogTitle=dialog==="profile"?t("Профил","Profile"):dialog==="family-tree"?t("Родословно дърво","Family tree"):dialog==="settings"?t("Настройки","Settings"):dialog==="give-up"?t("Приключване на живота","End this life"):dialog==="pregnancy-end"?t("Прекъсване на бременността","End the pregnancy"):dialog==="rewind"?rewindLabel[l]:t("Нов живот","New life");
  function commit(next:Session,sound?:GameCue|false){
    next=reconcileSuccession(next);
    const previous=live.current.life;
    if(next.life!==previous){
      actionableLife.current=sound===false ? null : next.life;
      const cue=sound ?? lifeCue(previous,next.life);
      if(cue)playCue(cue);
    }
    setContentHistory(next);live.current=next;setSession(next);
    if(!persist(next))setNotice("temporary");
  }
  useEffect(()=>{
    if(!persist(live.current))setNotice("temporary");
    function sync(e:StorageEvent){
      if(e.key===SAVE_KEY&&e.newValue){const saved=deserialize(e.newValue);if(saved){
        actionableLife.current=null;
        const next={...saved,life:startCareerLife(saved.life)};setContentHistory(next);live.current=next;setSession(next);
      }}
      if(e.key===LANGUAGE_KEY&&(e.newValue==="bg"||e.newValue==="en"))setLanguage(e.newValue);
    }
    window.addEventListener("storage",sync);return ()=>window.removeEventListener("storage",sync);
  },[]);
  const decisionSoundKey=workDecision?.key??pendingDecision?.key
    ?? (showJournal&&pregnancyNotice ? [s.seed,s.age,pregnancyNotice.kind].join("-") : null);
  useEffect(()=>{
    if(!decisionSoundKey||decisionSoundKey===lastDecisionSound.current)return;
    lastDecisionSound.current=decisionSoundKey;
    if(actionableLife.current===s||optional)playCue("popup");
  },[decisionSoundKey,optional,playCue,s]);
  function toggleAudio(key:keyof AudioPreferences){
    const preferences={...audioPreferences,[key]:!audioPreferences[key]};
    setAudioPreferences(preferences);
    saveAudioPreferences(preferences);
  }
  useEffect(()=>{ if(analyticsConsent) void beginWebAnalyticsSession(); },[analyticsConsent]);
  useEffect(()=>{
    document.documentElement.lang=l;
    if(screen==="game")document.title=gameName[l]+" · "+lifeName(l,s);
    else if(screen==="album")document.title=gameName[l]+" · "+t("Албум","Album");
    else if(screen==="avatar")document.title=gameName[l]+" · "+t("Създай аватар","Create avatar");
    else if(screen==="store")document.title=gameName[l]+" · "+storeCopy.title[l];
    else if(screen==="history")document.title=gameName[l]+" · "+historyTitle[l];
    else if(screen==="justice")document.title=gameName[l]+" · "+justiceTitle(s)[l];
    else document.title=gameName[l];
  },[l,screen,s]);
  useLayoutEffect(()=>{
    const position=nextLogPosition.current;
    if(focusScreen.current){
      focusScreen.current=false;
      const viewport=viewportRef.current;
      if(viewport)viewport.scrollTop=returnScroll.current??0;
      returnScroll.current=null;
      if(!position?.focus&&tab!=="assets"&&!showMemorial)mainRef.current?.focus({preventScroll:true});
    }
    if(screen==="game"&&tab==="journal"&&position){
      nextLogPosition.current=null;
      if(!showMemorial)scrollToLog(position);
    }
  },[s,tab,screen,showMemorial]);
  useEffect(()=>{
    if(!dialog||!dialogRef.current)return;
    const d=dialogRef.current;d.showModal();
    return ()=>{if(d.open)d.close()};
  },[dialog]);
  function setLocale(){
    const next=l==="bg"?"en":"bg";setLanguage(next);
    try{localStorage.setItem(LANGUAGE_KEY,next)}catch{/* In-memory language still works. */}
  }
  function openStore(from: "home" | "profile" | "game", product?: StoreProductId) {
    storeOrigin.current = from === "game" ? { screen: from, scroll: viewportRef.current?.scrollTop ?? 0 } : { screen: from };
    setStoreProduct(product ?? (from === "profile" ? wardrobeProductFor(s.avatar?.presentation) : undefined));
    setDialog(null);
    focusScreen.current = true;
    setScreen("store");
  }
  function closeStore() {
    const from = storeOrigin.current;
    focusScreen.current = true;
    if (from.screen === "game") returnScroll.current = from.scroll;
    setScreen(from.screen === "profile" ? "game" : from.screen);
    if (from.screen === "profile") setDialog("profile");
  }
  function openCareerPack(pack: PremiumCareerId, action?: string, fromStore = false) {
    if (!premiumOwned.includes(pack)) {
      openStore("game", pack);
      return;
    }
    if (action) {
      setCareerAction({ pack, id: action });
      return;
    }
    setScreen("game");
    if (!fromStore && premiumWork(s, premiumOwned).includes(pack)) route("workplace", undefined, pack);
    else route("career", "special", pack);
  }
  function openPremium(product: PremiumProduct, from: "store" | "game" | "home" | "agenda" = "game", action?: string) {
    if (isPremiumCareer(product)) {
      openCareerPack(product, action, from === "store");
      return;
    }
    if(product==="vampire"){
      setNightSection(undefined);
      if(action&&nightAvailable){setNightAction(action);return;}
    }
    premiumOrigin.current = from;
    setPremiumProduct(product);
    setPremiumAction(action);
    focusScreen.current = true;
    if (from === "store") setStoreProduct(product);
    setScreen("premium");
    viewportRef.current?.scrollTo(0, 0);
  }
  function openNight(section?: NightSection) {
    openPremium("vampire");
    setNightSection(section);
  }
  const runNight: NightAct = id => {
    const before = live.current.life;
    act(life => doPremiumAction(life, "vampire", id, premiumOwned, undefined, before.age));
    const after = live.current.life;
    if (after === before) return;
    const entry = after.history.slice(before.history.length).find(row => row.id === "premium-vampire-" + id);
    if (!entry) return;
    if (!isAwakenedVampire(before.premium?.vampire) && isAwakenedVampire(after.premium?.vampire)) {
      openJournal(after, true);
    }
    return { entry, before, after };
  };
  function openPremiumStore() {
    if (premiumOrigin.current !== "store") storeOrigin.current = {screen:"premium"};
    setStoreProduct(premiumProduct);
    setScreen("store");
  }
  function openVipDraft(slot: VipSlot) {
    newVipSlot.current = slot;
    setScreen("avatar");
  }
  function closePremium() {
    if(premiumOrigin.current==="game"&&tab==="journal"){openJournal(live.current.life,true);return;}
    setScreen(premiumOrigin.current);
  }
  function openMenuScreen(which:"home"|"album"|"history"){
    if(screen===which)return;
    nextLogPosition.current=null;
    focusScreen.current=true;
    setScreen(which);
  }
  function openJournal(life:GameState,currentYear=false,entry?:Memory){
    const position = entry ? {age:entry.age,activityId:entry.id}
      : !life.commands.length ? null : currentYear ? {age:life.age} : lastLogPosition(life);
    nextLogPosition.current=position && {...position,focus:true};
    focusScreen.current=true;
    setTab("journal");
    setScreen("game");
  }
  function readFinishedJournal(){
    setReadingFinishedLife(s);
    openJournal(s,true);
  }
  function requestRewind(){
    if(rewindAge===undefined||live.current.life!==s)return;
    rewindTarget.current=s;
    setDialog("rewind");
  }
  function confirmRewind(){
    const current=live.current;
    if(rewindTarget.current!==current.life)return;
    const next=rewindLife(current,premiumOwned);
    if(next===current)return;
    close();
    setReadingFinishedLife(null);
    setCityPrompt(null);
    lastDecisionSound.current=null;
    commit(next,false);
    openJournal(next.life,true);
  }
  function startHeir(id:PeopleId, living=false){
    const current=live.current;
    if(current.life!==s)return;
    const next=living?switchToHeir(current,id):continueAsHeir(current,id);
    if(next===current)return;
    setReadingFinishedLife(null);
    commit(next,false);
    trackWebGameEvent("life_started");
    openJournal(next.life,true);
  }
  function startLife(){
    if(hasStartedLife(live.current.life))setDialog("replay");
    else openAvatarCreator();
  }
  function startRandomLife(){
    if(hasStartedLife(live.current.life))setDialog("random-replay");
    else confirmRandomLife();
  }
  function confirmRandomLife(){
    close();
    startWithAvatar(randomLifeDraft());
  }
  function openAvatarCreator(){
    avatarOrigin.current=screen==="game"?"game":"home";
    nextLogPosition.current=null;
    focusScreen.current=true;
    close();
    setScreen("avatar");
  }
  function cancelAvatarCreator(){
    if (newVipSlot.current !== undefined) { newVipSlot.current = undefined; setScreen("premium"); return; }
    if(avatarOrigin.current==="game"&&tab==="journal"){
      openJournal(live.current.life);
      return;
    }
    focusScreen.current=true;
    setScreen(avatarOrigin.current);
  }
  function route(which:Tab, panel?:CareerPanel, track?:PremiumCareerId){
    if(which!=="people")setJournalPerson(undefined);
    if(which==="career"){
      setCareerStart(panel);
      setCareerTrack(track);
    }
    if(which==="workplace")setWorkTrack(track);
    const position=which==="journal"?lastLogPosition(live.current.life):null;
    if(tab===which){
      if(position)scrollToLog(position);
      return;
    }
    setSlideMenu(tab==="journal"&&(which==="people"||which==="assets"||which==="more"));
    nextLogPosition.current=position;
    focusScreen.current=true;
    setTab(which);
  }
  function openPerson(id:PeopleId){
    setJournalPerson(id);
    route("people");
  }
  function openMore(category:LifeActivityCategory|null=null,parent:MoreParent="journal",dating=false){
    setMoreMenu(menu=>({category,parent,dating,version:menu.version+1}));
    route("more");
  }
  function openGuidance(destination:GuidanceDestination){
    switch(destination){
      case "journal": openJournal(live.current.life,true); return;
      case "justice": openJustice(); return;
      case "hospital": case "adoption": setScreen("game");openMore(destination);return;
      case "bank": setScreen("game");openAssets("funds");return;
      case "housing": setScreen("game");openAssets("property");return;
      case "workplace": setScreen("game");route("workplace");return;
      default: setScreen("game");route("career",destination);
    }
  }
  function openJustice(from:"journal"|"more"="journal"){
    justiceOrigin.current=from;
    nextLogPosition.current=null;
    focusScreen.current=true;
    setScreen("justice");
  }
  function closeJustice(){
    if(justiceOrigin.current==="more"&&!hasCourtDecision(s)&&!inCustody(s)){
      focusScreen.current=true;
      setTab("more");
      setScreen("game");
    }else{
      openJournal(live.current.life);
    }
  }
  function openAssets(from:"overview"|"funds"|"property"){
    setAssetStart(from);
    route("assets");
  }
  function openSettings(){
    setSlideMenu(showJournal);
    setDialog("settings");
  }
  function updateAnalyticsConsent(enabled:boolean){
    writeAnalyticsConsent(enabled);
    setAnalyticsConsent(enabled);
  }
  function backFromCategory(){
    route(moreMenu.parent);
  }
  function openAlbum(){
    route("album");
  }
  function requestGiveUp(){
    if(live.current.life.finished)return;
    endTarget.current=live.current.life;
    setDialog("give-up");
  }
  function finishLife(){
    const current=live.current;
    const ended=current.life===endTarget.current ? giveUp(current.life,current.life.age) : current.life;
    close();
    if(ended===current.life)return;
    commit({...current,life:ended});
    if(ended.finished&&!current.life.finished)trackWebGameEvent("life_ended");
    openJournal(ended);
  }
  function openPersonAction(contact:PeopleId,options:LifeActivityOption[]){
    const firstOption=options[0];
    if(!firstOption||personAction)return;
    const flow:PersonActionFlow={contact,seed:s.seed,age:s.age,ids:options.map(option=>option.id),
      branch:firstOption.branch,outcome:null};
    if(options.length===1&&!firstOption.confirm)takePersonAction(flow,firstOption.id);
    else setPersonAction(flow);
  }
  function takePersonAction(flow:PersonActionFlow,id:string){
    const current=live.current;
    if(flow.outcome||current.life!==s||s.seed!==flow.seed||s.age!==flow.age)return;
    const gift=flow.branch?.id==="give-money"&&giftRecipient(id)===flow.contact&&id.split(".")[3]?.startsWith("custom-")
      ?getLifeActivityDefinition(id):undefined;
    const option=gift?lifeActivityOption(s,gift):flow.ids.includes(id)?getPersonActivities(s,flow.contact).find(choice=>choice.id===id):undefined;
    if(!option||option.blocked)return;
    const updated=doLifeActivity(s,option.id,s.age);
    const entry=updated.history.at(-1);
    if(updated===s||updated.history.length===s.history.length||!entry)return;
    const before=personRelationship(s,flow.contact);
    const relationshipEnded=s.lifeSystems.family.partner===flow.contact&&updated.lifeSystems.family.partner!==flow.contact;
    const after=relationshipEnded?null:personRelationship(updated,flow.contact);
    setPersonAction(updated.lifeSystems.reproduction.notice ? null
      : {...flow,outcome:{entry,title:option.branch?.label??option.label,
        relationship:before!==null&&after!==null&&before!==after?{before,after}:null}});
    commit({...current,life:updated});
  }
  function act(fn:(v:GameState)=>GameState){
    const current=live.current;
    if(current.life!==s)return;
    const updated=fn(current.life);
    if(updated!==current.life){
      const entry=updated.history.length>s.history.length?updated.history.at(-1):undefined;
      if(entry?.kind==="choice"||entry?.decision||(entry?.kind==="action"&&entry.id.startsWith("city-life."))){
        nextLogPosition.current={age:entry.age,activityId:entry.id,focus:true};
      }
      commit({...current,life:updated});
      return entry;
    }
  }
  function requestCareerAction(id:string){
    if(pathReview(s,id))setCareerReview({id,life:s});
    else act(v=>doPathAction(v,id,s.age));
  }
  const actionReview=careerReview?.life===s ? pathReview(s,careerReview.id) : undefined;
  function confirmCareerAction(){
    setCareerReview(undefined);
    if(careerReview?.life===s)act(v=>doPathAction(v,careerReview.id,s.age));
  }
  function nextYear(){
    const current=live.current;
    if(current.life!==s)return;
    if(s.finished){setDialog("replay");return;}
    if(screen==="justice"&&(pregnancyTurn||pregnancyNotice||s.lifeSystems.reproduction.naming)){
      openJournal(s);
      return;
    }
    if(!pregnancyTurn&&!pregnancyNotice&&!s.lifeSystems.reproduction.naming&&hasCourtDecision(s)){
      openJustice();
      return;
    }
    if(hospitalTurn){
      openGuidance("hospital");
      return;
    }
    if(!pregnancyTurn&&hasPendingStoryDecision(s)){
      route("journal");
      return;
    }
    const next=playYear(s);
    if(next===s){
      if(screen==="justice")openJournal(s);
      else route("journal");
      return;
    }
    const latestEvent = next.history.slice(s.history.length).filter(entry => entry.kind === "event" || entry.kind === "end" || entry.kind === "path").at(-1);
    nextLogPosition.current={age:latestEvent?.age ?? next.age,focus:true,activityId:pregnancyTurn ? latestEvent?.id : undefined};
    commit({...current,life:next});
    if(next.age>s.age)trackWebGameEvent("year_advanced");
    if(next.finished&&!s.finished)trackWebGameEvent("life_ended");
    const {naming,notice,pregnancy}=next.lifeSystems.reproduction;
    if(hasCourtDecision(next)&&!naming&&!notice&&!pregnancy?.gestation)openJustice();
    else if(screen==="justice"&&(naming||notice||pregnancy?.gestation||next.finished))openJournal(next,true);
    else setTab("journal");
  }
  function pregnancyAction(kind:PregnancyAction){
    const current=live.current;
    if(current.life!==s)return;
    const updated=doPregnancyAction(s,kind,s.age);
    if(updated===s)return;
    commit({...current,life:updated});
    if(updated.history.length!==s.history.length)openJournal(updated,true,updated.history.at(-1));
  }
  function requestPregnancyEnd(){
    if(!canEndPregnancy(s))return;
    pregnancyEndTarget.current=s;
    setDialog("pregnancy-end");
  }
  function confirmPregnancyEnd(){
    const target=pregnancyEndTarget.current;
    close();
    if(target===s)pregnancyAction("pregnancy-end");
  }
  function saveBabyNames(names:string[],surname:SurnameSource){
    const current=live.current;
    if(current.life!==s)return;
    const updated=nameNewborns(s,names,surname,s.age);
    if(updated===s)return;
    commit({...current,life:updated});
    openJournal(updated,true);
  }
  function relocate(city: City) {
    const current = live.current;
    if (current.life !== s) return;
    const next = doAction(s, "move." + city);
    if (next === s) return;
    commit({ ...current, life: next });
    openJournal(next, true);
  }
  function toggleTrialVip() {
    const active = !vip;
    setVip(active);
    try { localStorage.setItem(VIP_TRIAL_KEY, active ? "on" : "off"); } catch { /* The preview still works in memory. */ }
  }
  function startWithAvatar(draft:NewLifeDraft, nightInheritance?: boolean) {
    const current = live.current;
    const next = createLifeInSlot(current, draft, newVipSlot.current);
    newVipSlot.current = undefined;
    if (next === current) return;
    const life = nightInheritance ? doPremiumAction(next.life, "vampire", "vampire.origin.legacy", premiumOwned) : next.life;
    commit({ ...next, life }, "birth");
    trackWebGameEvent("life_started");
    openJournal(life, true);
  }
  function exportSave(){
    const b=new Blob([serialize(live.current)],{type:"application/json"});
    const url=URL.createObjectURL(b),a=document.createElement("a");a.href=url;a.download=backupFilename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  const [importMessage,setImportMessage]=useState<"invalid"|"ready"|null>(null);
  const importRef=useRef<Session|null>(null);
  function close(){
    setDialog(null);
    setImportMessage(null);
    importRef.current=null;
    endTarget.current=null;
    pregnancyEndTarget.current=null;
    rewindTarget.current=null;
  }
  function importBackup(){
    if(!importRef.current)return;
    const restored=restoreSession(live.current,importRef.current);
    commit(restored,false);
    close();
    openJournal(restored.life);
  }
  const playLabel = hospitalTurn ? guidanceAction("hospital")[l] : pregnancyTurn?.[l] ?? (s.finished ? t("Нов живот","New life")
    : hasCourtDecision(s) ? t("Виж делото","Open criminal case") : t("Следваща година","Next year"));
  function navItem(k:Exclude<Tab,"workplace">) {
    const icon = k==="career" ? isSchoolAge(s.age) ? "school" : "bag" : k;
    const active=tab===k||(k==="career"&&tab==="workplace");
    return <button data-tab={k} className="nav-item" aria-current={active?"page":undefined} onClick={()=>k==="more"?openMore():k==="assets"?openAssets("overview"):route(k)}><Icon name={icon}/><span>{labels[k]}</span></button>;
  }
  const closeLabel=screen==="album"?t("Към менюто","Back to main menu"):t("Към дневника","Back to journal");
  const closeMenu=()=>screen==="album"?openMenuScreen("home"):openJournal(live.current.life);
  const menuProps={onClose:closeMenu,closeLabel};
  const categoryBackLabel={
    people:t("Назад към Хора","Back to People"),
    places:t("Назад към Места","Back to Places"),
    journal:t("Назад към дневника","Back to journal"),
  }[moreMenu.parent];
  const toolbar = <div className="masthead-actions">
    {showJournal && !s.finished && <button type="button" className="icon-button" data-testid="open-agenda"
      aria-label={t("Предстоящи","Upcoming")} title={t("Предстоящи","Upcoming")} onClick={()=>setScreen("agenda")}>
      <Icon name="calendar" size={18}/>
    </button>}
    {showJournal&&!s.finished&&rewindAge!==undefined&&<button type="button" className="icon-button rewind-control"
      data-testid="rewind-year" aria-label={rewindLabel[l]} title={rewindLabel[l]} aria-haspopup="dialog" onClick={requestRewind}>
      <Icon name="rewind" size={18}/>
    </button>}
    {showNav&&<button type="button" className="icon-button store-control" data-testid="journal-store"
      aria-label={t("Магазин","Store")} title={t("Магазин","Store")} onClick={()=>openStore("game")}><Icon name="bag" size={18}/></button>}
    <button type="button" className="icon-button" data-testid="settings" onClick={openSettings} aria-label={t("Настройки","Settings")}><Icon name="settings"/></button>
  </div>;
  return <div className={screen==="home"?"app-shell app-shell--home":"app-shell"} data-night={awakened || undefined} data-vip-theme={s.premium?.vip?.theme || undefined} data-vip-frame={s.premium?.vip?.frame || undefined}>
    {!showMemorial&&(screen==="game"||screen==="album")&&<header className={"masthead"+(showNav?" journal-masthead":"")}>
      {showNav&&<div className="journal-banner">
        <button type="button" className="icon-button" aria-label={t("Главно меню","Main menu")} onClick={()=>openMenuScreen("home")}><Icon name="menu" size={18}/></button>
        <div className="banner-identity"><GameMark l={l}/><CityBadge city={s.city} l={l}/></div>
        {toolbar}
      </div>}
      <CharacterHeader life={s} l={l} onProfile={showNav?()=>setDialog("profile"):undefined}
        onWallet={showNav?()=>openAssets("funds"):undefined}/>
    </header>}
    {notice&&<div className="save-notice" role="status"><span>{notice==="temporary"?t("Браузърът не запази играта. Можеш да изтеглиш копие от Настройки.","This browser couldn’t save your game. Download a backup in Settings."):notice==="recovered"?t("Дневникът е възстановен от предишния запис.","Your journal was restored from its previous save."):t("Предишният запис е повреден. Започваш нова глава.","The previous save was damaged. A new chapter has begun.")}</span><NavigationButton label={t("Затвори","Dismiss")} onClick={()=>setNotice(null)}/></div>}
    <div className={showMemorial?"game-layout memorial-layout":screen==="premium"&&premiumProduct==="vampire"?"game-layout night-layout":screen==="premium"&&premiumProduct==="vip"?"game-layout vip-layout":screen==="store"?"game-layout store-layout store-shop":screen==="premium"||screen==="agenda"?"game-layout store-layout":screen==="avatar"?"game-layout avatar-layout":screen==="game"?(tab==="journal"?"game-layout journal-layout":tab==="more"||tab==="people"||tab==="assets"?"game-layout more-layout":"game-layout"):screen==="history"?"game-layout history-layout":"game-layout start-layout"} ref={viewportRef}>
      <main className={screen==="home"?"main-column start-column":((tab==="people"||tab==="assets")&&screen==="game"&&slideMenu)?"main-column menu-enter":"main-column"} id="main" ref={mainRef} tabIndex={-1}>
      {screen==="home"?<HomeHub life={s} l={l} intro={homeIntro} onIntroEnd={finishHomeIntro} onContinue={()=>openJournal(live.current.life)} onNewLife={startLife} onRandomLife={startRandomLife}
        onStore={()=>openStore("home")} onLives={()=>premiumPlaytest ? openPremium("vip", "home") : openMenuScreen("album")}
        onGuide={()=>setDialog("guide")} onHistory={()=>openMenuScreen("history")} onSettings={openSettings}
        music={audioPreferences.music} onMusic={()=>toggleAudio("music")}/>:
       screen==="history"?<BgHistory l={l} onBack={()=>openMenuScreen("home")} refresh={refreshContent}/> :
       screen==="store"?<PremiumStore l={l} avatar={s.avatar} age={s.age} initialProduct={storeProduct} owned={premiumOwned} onPlay={id => openPremium(id, "store")} onClose={closeStore}/>:
       screen==="agenda"?<PremiumAgendaScreen life={s} l={l} onBack={()=>openJournal(live.current.life)}
        onGuidance={openGuidance}
        onOpen={(pack, action)=>pack ? openPremium(pack, "agenda", action) : openJournal(live.current.life)}/>:
       screen==="premium"&&premiumProduct==="vampire"?<NightLifeScreen life={s} l={l} initialSection={nightSection} initialAction={premiumAction}
        owned={premiumOwned.includes("vampire")} onClose={closePremium} onStore={openPremiumStore}
        onPeople={()=>{setScreen("game");route("people");}} onSelect={setNightAction} onAct={runNight}/>:
       screen==="premium"&&premiumProduct==="vip"?<VipScreen session={session} l={l} owned={premiumOwned.includes("vip")} playtest={premiumPlaytest}
        initialAction={premiumAction} initialSection={premiumOrigin.current==="agenda"?"family":undefined}
        onClose={closePremium} onStore={openPremiumStore} onNewSlot={openVipDraft} onJournal={()=>openJournal(live.current.life,true)}
        onSession={update => {
          if (live.current !== session) return false;
          const next = update(session);
          if (next === session) return false;
          commit(next, false);
          return true;
        }}
        onAction={id => act(v => doPremiumAction(v, "vip", id, premiumOwned, undefined, s.age))}/>:
       screen==="premium"?<PremiumGameplayScreen key={premiumProduct + "-" + s.seed} product={premiumProduct} initialAction={premiumAction} session={session} l={l} playtest={premiumPlaytest}
        onStore={openPremiumStore} onClose={closePremium} onAppearanceApproval={()=>openPremium("actor", "game", "negotiate-look")}
        onAction={(id, input) => {
          const count = s.history.length;
          act(v => doPremiumAction(v, premiumProduct, id, premiumOwned, input, s.age));
          return live.current.life.history.slice(count).find(entry => entry.kind === "action");
        }}/>:
       screen==="justice"?<JusticeScreen life={s} l={l} onBack={closeJustice} onAdvance={nextYear}
        onChoose={id=>act(v=>doJusticeAction(v,id,s.age))}/>:
       screen==="avatar"?<AvatarCreator l={l} vip={vip || newVipSlot.current !== undefined} onVip={toggleTrialVip} nightAvailable={premiumOwned.includes("vampire")} onClose={cancelAvatarCreator} onStart={startWithAvatar}/>:
       screen==="album"?<Album {...menuProps} back s={s} archive={session.album} l={l}/>:
       showMemorial?<LifeEpilogue life={s} l={l} onAlbum={()=>openAlbum()} onReplay={()=>setDialog("replay")}
         onTree={()=>setDialog("family-tree")} onJournal={readFinishedJournal} onContinue={startHeir}
         onRewind={rewindAge!==undefined?requestRewind:undefined}/>:
       tab==="journal"?<Journal s={s} l={l} onCityDecision={()=>setCityPrompt(cityDecision(s)?.key??null)} onWeddingDecision={()=>setCityPrompt(weddingDecision(s)?.key??null)} onChildhoodDecision={()=>setCityPrompt(childhoodDecision(s)?.key??null)} onFamilyDecision={()=>setCityPrompt(familyDecision(s)?.key??null)} onAction={id=>act(v=>doAction(v,id,s.age))} onAlbum={()=>openAlbum()} onReplay={()=>setDialog("replay")} onMemorial={()=>setReadingFinishedLife(null)} onFamilyLetter={id=>openPremium("vampire","game",id)} onMore={openMore} onEndPregnancy={requestPregnancyEnd} onPregnancyPlan={choice=>pregnancyAction(choice===0?"pregnancy-plan-first":"pregnancy-plan-second")} onCareer={()=>route("career")} onJustice={()=>openJustice()} onGuidance={openGuidance}
         premiumOwned={premiumOwned} onOpenCareer={openCareerPack}
         onPerson={openPerson} onNight={nightAvailable?openNight:undefined} onNightAction={setNightAction}/>:
       tab==="career"?<Career key={(careerStart??"")+":"+(careerTrack??"")} initialPanel={careerStart} initialTrack={careerTrack} s={s} l={l} onClose={closeMenu}
         onMaternityReturn={()=>act(v=>doMaternityReturn(v,s.age))} onWorkplace={pack=>route("workplace",undefined,pack)}
         onPlaces={()=>{setPlacesFromCareer(true);route("places");}} owned={premiumOwned} onPremiumAction={setCareerAction}
         onPremiumStore={pack=>{setCareerStart("special");setCareerTrack(pack);openStore("game",pack);}} onAction={requestCareerAction}/>:
       tab==="workplace"?<Workplace s={s} l={l} onClose={closeMenu} onCareer={()=>route("career")} initialTrack={workTrack} owned={premiumOwned}
         onPremiumAction={setCareerAction} onAction={requestCareerAction} onPerson={openPerson} onNight={nightAvailable?setNightAction:undefined}/>:
       tab==="people"?<People {...menuProps} s={s} l={l} initialPerson={journalPerson} onFamily={()=>openMore("family","people")}
        onDating={()=>openMore("family","people",true)} onLegacy={()=>openMore("legacy","people")} onTree={()=>setDialog("family-tree")} onActivity={openPersonAction}
        onSwitchHeir={id=>startHeir(id,true)} onNight={nightAvailable?setNightAction:undefined}/>:
       tab==="assets"?<Assets life={s} l={l} initialPage={assetStart} onClose={closeMenu} onRentals={()=>{setAssetStart("property");openPremium("rentals");}}
        onAction={id=>act(v=>doLifeActivity(v,id,s.age))} onJournal={entry=>openJournal(live.current.life,true,entry)}/>:
       tab==="places"?<Places back focusJobs={placesFromCareer} onClose={placesFromCareer?()=>route("career","vacancies"):()=>openMore()}
        closeLabel={placesFromCareer?t("Назад към обявите","Back to vacancies"):lifeNavigationCopy.backToActivities[l]}
        s={s} l={l} onVampire={()=>openPremium("vampire")} onNightAction={nightAvailable?setNightAction:undefined} onHolidays={()=>openMore("holidays","places")} onMove={relocate}/>:
       tab==="more"?<More {...menuProps} key={moreMenu.version} life={s} l={l} initialCategory={moreMenu.category} initialDating={moreMenu.dating} animateEntry={slideMenu&&moreMenu.category===null}
        onActivity={id=>act(v=>doLifeActivity(v,id,s.age))} onGiveUp={requestGiveUp} onSwitchHeir={id=>startHeir(id,true)} onJournal={()=>openJournal(live.current.life,true)} onHospital={()=>openMore("hospital")} onPlaces={()=>{setPlacesFromCareer(false);route("places");}} onJustice={()=>openJustice("more")}
        onNight={nightAvailable?()=>openNight():undefined}
        onContact={openPerson}
        onAesthetics={()=>{setMoreMenu({...moreMenu,category:"aesthetics"});openPremium("aesthetics");}} onCategoryBack={moreMenu.category?backFromCategory:undefined} categoryBackLabel={categoryBackLabel}/>:
       <Album {...menuProps} back s={s} archive={session.album} l={l}/>}
    </main></div>
    {showNav&&!menuDialog&&<footer className="game-footer"><nav className="bottom-nav" aria-label={t("Навигация","Navigation")}>
      <div className="nav-inner">
        {navItem("career")}{navItem("people")}
        <button className="play-control" data-testid="advance" data-play-mode={hospitalTurn ? "hospital" : pregnancyTurn ? "pregnancy" : "year"} onClick={nextYear}
          aria-label={playLabel} title={playLabel}>
          <span className="play-face" aria-hidden="true">{hospitalTurn ? <Icon name="plus"/> : <PlaySymbol/>}</span><span>{hospitalTurn || s.finished || pregnancyTurn || hasCourtDecision(s) ? playLabel : "+1 " + t("година","year")}</span>
        </button>
        {navItem("assets")}{navItem("more")}
      </div>
    </nav><StatsBars life={s} l={l}/></footer>}
    {screen==="game"&&!s.finished&&!dialog&&!personAction&&!careerAction&&pregnancyNotice
      &&!(tab==="more"&&s.history.at(-1)?.id.startsWith("family.casual."))&&
      <PregnancyDialog notice={pregnancyNotice} l={l} onProceed={()=>pregnancyAction(pregnancyNotice.kind==="test"?"pregnancy-test":"pregnancy-read")}/>}
    {screen==="game"&&!s.finished&&!dialog&&!personAction&&!careerAction&&!pregnancyNotice&&s.lifeSystems.reproduction.naming&&
      <BirthNamingDialog key={s.seed+"-"+s.age} life={s} birth={s.lifeSystems.reproduction.naming} l={l} onSave={saveBabyNames}/>}
    {workDecision&&<WorkDecisionDialog key={workDecision.key} decision={workDecision} l={l} onChoose={id=>act(v=>doPathAction(v,id,s.age))}/>}
    {actionReview&&<ChoiceSheet title={actionReview.title[l]} onClose={()=>setCareerReview(undefined)} closeLabel={t("Отказ","Cancel")}
      footer={<button className="primary-button" type="button" data-testid="confirm-career-action" onClick={confirmCareerAction}>{actionReview.confirm[l]}</button>}>
      <p>{actionReview.detail[l]}</p>
    </ChoiceSheet>}
    {pendingDecision&&<DecisionDialog key={pendingDecision.key} decision={pendingDecision} age={s.age} l={l}
      onClose={()=>pendingDecision.kind==="wedding"?setCityPrompt(null):act(v=>skipDecision(v,pendingDecision.id,s.age))}
      onChoose={id=>act(v=>pendingDecision.kind==="story"?choose(v,id,s.age):doAction(v,id,s.age))}/>}
    {personAction&&<PersonActionDialog flow={personAction} life={s} l={l} onClose={()=>setPersonAction(null)}
      onChoose={id=>takePersonAction(personAction,id)}/>}
    {nightAction&&nightAvailable&&<NightActionDialog key={nightAction} id={nightAction} life={s} l={l}
      onClose={()=>setNightAction(undefined)} onSelect={setNightAction} onAct={runNight}/>}
    {careerAction&&<PremiumCareerDialog key={careerAction.pack+":"+careerAction.id} selection={careerAction} life={s} l={l}
      onClose={()=>setCareerAction(undefined)}
      onAct={input=>act(v=>doPremiumAction(v,careerAction.pack,careerAction.id,premiumOwned,input,s.age))}/>}
    {dialog&&<dialog key={dialog} ref={dialogRef} className={dialog==="guide"?"modal-card game-menu-dialog how-to-play-dialog":menuDialog?"modal-card game-menu-dialog":dialog==="profile"?"modal-card player-profile-dialog":dialog==="family-tree"?"modal-card family-tree-dialog":"modal-card"} onCancel={close} aria-labelledby="dialog-heading" onClick={e=>{if(e.target===e.currentTarget){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close()}}}>
      {dialog==="guide"?<HowToPlay l={l} hasLife={hasStartedLife(s)} onBack={close} onPlay={()=>{
        close();
        if(hasStartedLife(live.current.life))openJournal(live.current.life);
        else startLife();
      }}/>:<>
      {menuDialog&&screen!=="home"&&<div className="game-menu-profile"><CharacterHeader life={s} l={l}/></div>}
      <div className={menuDialog?(slideMenu&&showJournal?"game-menu-content menu-enter":"game-menu-content"):undefined}>
      {menuDialog?<MenuTitle onClose={close} back={screen==="home"} closeLabel={screen==="home"?t("Назад към менюто","Back to main menu"):t("Затвори","Close")}><h2 id="dialog-heading">{dialogTitle}</h2></MenuTitle>:<div className="dialog-head"><h2 id="dialog-heading">{dialogTitle}</h2><NavigationButton label={t("Затвори","Close")} onClick={close}/></div>}
      {dialog==="profile"?<PlayerProfile life={s} l={l} onAesthetics={()=>{close();openMore("aesthetics");}} onWardrobe={()=>premiumPlaytest ? (close(), openPremium(wardrobeProductFor(s.avatar?.presentation))) : openStore("profile")}/>:
      dialog==="family-tree"?<FamilyTree life={s} l={l}/>:
      dialog==="rewind"?(rewindAge!==undefined&&<>
        <p>{rewindNotice(rewindAge)[l]}</p>
        <div className="dialog-actions">
          <button type="button" className="secondary-button" autoFocus onClick={close}>{t("Отказ","Cancel")}</button>
          <button type="button" className="primary-button rewind-button" data-testid="confirm-rewind"
            disabled={rewindTarget.current!==s} onClick={confirmRewind}>{t("Потвърди","Confirm")}</button>
        </div>
      </>):
      dialog==="pregnancy-end"?<>
        <p>{t("Потвърди, че избираш да прекъснеш бременността. След това Play се връща към годишния цикъл.",
          "Confirm your decision to end the pregnancy. Play returns to the yearly cycle afterwards.")}</p>
        <div className="dialog-actions">
          <button className="secondary-button" autoFocus onClick={close}>{t("Назад","Back")}</button>
          <button className="primary-button" disabled={!canEndPregnancy(s) || pregnancyEndTarget.current!==s} onClick={confirmPregnancyEnd}>
            {t("Потвърди прекъсването","Confirm decision")}
          </button>
        </div>
      </>:dialog==="give-up"?<>
        <p>{t("Тази история ще приключи на текущата възраст. Дневникът остава достъпен в албума.","This story will end at the current age. The journal will remain available in the album.")}</p>
        <div className="dialog-actions">
          <button className="secondary-button" autoFocus onClick={close}>{t("Продължи да играеш","Keep playing")}</button>
          <button className="primary-button end-life-confirm" data-testid="confirm-give-up" onClick={finishLife}>{t("Приключи живота","End this life")}</button>
        </div>
      </>:dialog==="replay"||dialog==="random-replay"?<>
        {replayAmbition&&<><h3>{replayAmbition.title[l]}</h3><p>{replayAmbition.detail[l]}</p></>}
        <p>{t("Можеш да избереш град на раждане или да оставиш избора на случайността. Този живот се пази в албума.",
          "Choose a birthplace or leave it to chance. This life stays in your album.")}</p>
        <div className="dialog-actions"><button className="secondary-button" onClick={close}>{t("Назад","Back")}</button><button className="primary-button" data-testid="confirm-replay" onClick={dialog==="random-replay"?confirmRandomLife:openAvatarCreator}>{dialog==="random-replay"?randomLifeLabel[l]:t("Към новия живот","Set up a new life")}</button></div>
      </>:
      <div className="settings-list"><button type="button" data-testid="language" onClick={setLocale}>{t("Език","Language")}<strong>{l==="bg"?"Български → English":"English → Български"}</strong></button>
      <button type="button" data-testid="audio-music" aria-pressed={audioPreferences.music} onClick={()=>toggleAudio("music")}>{t("Музика","Music")}<strong>{audioPreferences.music?t("Включена","On"):t("Изключена","Off")}</strong></button>
      <button type="button" data-testid="audio-effects" aria-pressed={audioPreferences.effects} onClick={()=>toggleAudio("effects")}>{t("Звукови ефекти","Sound effects")}<strong>{audioPreferences.effects?t("Включени","On"):t("Изключени","Off")}</strong></button>
      <button type="button" aria-pressed={analyticsConsent} onClick={()=>updateAnalyticsConsent(!analyticsConsent)}>{t("Анонимни анализи на играта","Anonymous game analytics")}<strong>{analyticsConsent?t("Включени","On"):t("Изключени","Off")}</strong></button>
      <p className="settings-analytics-note">{t("По избор. Изпращат се само отваряне, нов живот, напредък по години и край на живот. Не се изпращат имена или съдържание от дневника.","Optional. Sends only app opens, new lives, years advanced and life ends. No names or journal contents are sent.")}</p>
      <button onClick={exportSave}>{t("Изтегли резервно копие","Download a backup")}<Icon name="down"/></button>
      <label className="import-label">{t("Възстанови от файл","Restore from a file")}<input type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const value=file.size<5_000_000?deserialize(await file.text()):null;importRef.current=value;setImportMessage(value?"ready":"invalid")}catch{setImportMessage("invalid")}e.target.value=""}}/></label>
      {importMessage==="ready"&&<><p>{t("Текущият живот ще остане в албума.","Your current life will stay in the album.")}</p><button className="secondary-button" onClick={importBackup}>{t("Възстанови избрания запис","Restore selected save")}</button></>}
      {importMessage==="invalid"&&<p role="alert">{t("Този файл не е съвместим запис на Булгарити.","This file is not a compatible Bulgarity save.")}</p>}
      {screen==="game"&&<button data-testid="replay" onClick={()=>{setDialog("replay");setImportMessage(null);importRef.current=null}}>{t("Започни друг живот","Start another life")}<Icon name="right"/></button>}</div>}
    </div></>}</dialog>}
  </div>;
}
const root=document.getElementById("root");
if(root)createRoot(root).render(<App/>);
