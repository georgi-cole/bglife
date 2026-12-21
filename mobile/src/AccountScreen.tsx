import { useRef, useState, type ComponentRef } from "react";
import { Alert, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { isAuthRetryableFetchError, type AuthError } from "@supabase/supabase-js";
import { accountClient } from "./account";
import { useGame } from "./game";
import { base, Button, color, translation } from "./ui";

export function AccountScreen() {
  const { account, language } = useGame();
  const { ready, user } = account;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef(false);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const t = (bg: string, en: string) => translation(language, bg, en);

  function failure(result: AuthError) {
    if (result.code === "invalid_credentials") return t("Имейлът или паролата са грешни.", "The email or password is incorrect.");
    if (result.code === "email_not_confirmed") return t("Потвърди имейла си, преди да влезеш.", "Confirm your email before signing in.");
    if (result.code === "weak_password") return t("Избери по-силна парола.", "Choose a stronger password.");
    if (result.code === "email_address_invalid") return t("Въведи валиден имейл адрес.", "Enter a valid email address.");
    if (result.code === "email_address_not_authorized") return t("Потвърждението до този имейл в момента е недостъпно.",
      "Confirmation email is unavailable for this address right now.");
    if (result.status === 429) return t("Твърде много опити. Опитай пак след малко.", "Too many attempts. Try again in a moment.");
    return t("Услугата за акаунти в момента е недостъпна. Опитай отново.", "The account service is unavailable right now. Try again.");
  }

  async function submit(action: "sign-in" | "sign-up" | "sign-out" | "delete") {
    const address = email.trim();
    const needsCredentials = action === "sign-in" || action === "sign-up";
    const canSubmit = needsCredentials ? !user && address && password : user;
    if (!ready || pending.current || !canSubmit) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const client = accountClient();
      if (action === "delete") {
        const { error: deletionError } = await client.rpc("delete_own_account");
        if (deletionError) {
          setError(t("Акаунтът не беше изтрит. Опитай отново.", "Couldn’t delete the account. Try again."));
          return;
        }
        setNotice(t("Акаунтът е изтрит.", "Your account was deleted."));
      }
      const credentials = { email: address, password };
      if (action === "sign-up") {
        const { data, error: result } = await client.auth.signUp(credentials);
        if (result) setError(failure(result));
        else {
          setCreating(false);
          setPassword("");
          if (!data.session) setNotice(t("Провери пощата си за потвърждение и се върни тук, за да влезеш.",
            "Check your email for a confirmation link, then return here to sign in."));
        }
      } else {
        const { error: result } = action === "sign-in"
          ? await client.auth.signInWithPassword(credentials)
          : await client.auth.signOut({ scope: "local" });
        if (result && (action === "sign-in" || !isAuthRetryableFetchError(result))) setError(failure(result));
        else setPassword("");
      }
    } catch {
      setError(t("Връзката с акаунта прекъсна. Опитай отново.", "Couldn’t reach your account. Try again."));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function confirmDeletion() {
    Alert.alert(t("Изтриване на акаунт", "Delete account"),
      t("Акаунтът ще бъде изтрит окончателно. Записите на този телефон ще останат.",
        "Your account will be permanently deleted. Saves on this phone will remain."), [
        { text: t("Отказ", "Cancel"), style: "cancel" },
        { text: t("Изтрий акаунта", "Delete account"), style: "destructive", onPress: () => { void submit("delete"); } },
      ]);
  }

  return <SafeAreaView style={base.page} edges={["bottom"]} testID="account-screen">
    <KeyboardAvoidingView style={styles.keyboard} behavior="padding">
      <ScrollView contentContainerStyle={base.scroll} keyboardShouldPersistTaps="handled">
        <View style={base.card}>
          {!ready ? <Text style={base.muted} accessibilityLiveRegion="polite">{t("Проверяваме сесията…", "Checking your session…")}</Text>
            : user ? <>
              <Text style={base.section} accessibilityRole="header">{t("Влязъл си в акаунта си", "You’re signed in")}</Text>
              <Text style={base.body}>{user.email}</Text>
              <Button secondary label={t("Изход", "Sign out")} testID="account-sign-out" disabled={busy} onPress={() => { void submit("sign-out"); }} />
              <Button secondary label={t("Изтрий акаунта", "Delete account")} disabled={busy} onPress={confirmDeletion} />
            </> : <>
              <Text style={base.section} accessibilityRole="header">
                {creating ? t("Нов акаунт", "Create an account") : t("Вход с имейл", "Sign in with email")}
              </Text>
              <View style={base.field}>
                <Text style={base.muted}>{t("Имейл", "Email")}</Text>
                <TextInput testID="account-email" value={email} onChangeText={setEmail} style={base.input} autoComplete="email"
                  accessibilityLabel={t("Имейл", "Email")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
                  returnKeyType="next" onSubmitEditing={() => passwordInput.current?.focus()} editable={!busy} />
              </View>
              <View style={base.field}>
                <Text style={base.muted}>{t("Парола", "Password")}</Text>
                <TextInput key={creating ? "new" : "current"} ref={passwordInput} testID="account-password" value={password} onChangeText={setPassword}
                  style={base.input} accessibilityLabel={t("Парола", "Password")} autoComplete={creating ? "new-password" : "current-password"}
                  autoCapitalize="none" autoCorrect={false} secureTextEntry returnKeyType="go"
                  onSubmitEditing={() => { void submit(creating ? "sign-up" : "sign-in"); }} editable={!busy} />
              </View>
              <Button label={creating ? t("Създай акаунт", "Create account") : t("Вход", "Sign in")} testID="account-submit"
                disabled={busy || !email.trim() || !password} onPress={() => { void submit(creating ? "sign-up" : "sign-in"); }} />
              <Button secondary label={creating ? t("Към входа", "Back to sign in") : t("Регистрация", "Create an account")}
                testID="account-toggle-registration" disabled={busy} onPress={() => {
                  setCreating(value => !value);
                  setPassword("");
                  setNotice("");
                  setError("");
                }} />
            </>}
          {notice !== "" && <Text style={base.body} accessibilityLiveRegion="polite">{notice}</Text>}
          {error !== "" && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
        </View>
        <Text style={base.muted}>{t("Записите на играта се пазят на този телефон. Можеш да играеш и без акаунт.",
          "Game saves stay on this phone. You can play without signing in.")}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  keyboard: { flex: 1 },
  error: { ...base.body, color: color.red },
});
