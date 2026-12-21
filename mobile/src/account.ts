import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { createClient, type AuthError, type SupabaseClient, type User } from "@supabase/supabase-js";
import * as AppleAuthentication from "expo-apple-authentication";
import { CryptoDigestAlgorithm, digest, digestStringAsync, getRandomValues, randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { openAuthSessionAsync } from "expo-web-browser";
import { supabasePublishableKey, supabaseUrl } from "../../src/supabaseConfig.ts";

let client: SupabaseClient | undefined;

function prepareAuthCrypto() {
  if (typeof TextEncoder !== "function" || typeof btoa !== "function") throw new Error("Missing authentication encoding APIs");
  if (typeof globalThis.crypto?.getRandomValues === "function" && typeof globalThis.crypto.subtle?.digest === "function") return;
  // Supabase's registration flow uses S256 PKCE. Hermes needs native randomness and SHA-256 for it.
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    writable: true,
    value: {
      getRandomValues,
      randomUUID,
      subtle: {
        async digest(algorithm: string, data: BufferSource) {
          if (algorithm !== "SHA-256") throw new Error("Unsupported authentication digest");
          return digest(CryptoDigestAlgorithm.SHA256, data);
        },
      },
    },
  });
}

export function accountClient() {
  if (client) return client;
  client = createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      storage: {
        async getItem(key) {
          // A Keychain read failure should leave the player signed out, with sign-in still available.
          try { return await SecureStore.getItemAsync(key); }
          catch { return null; }
        },
        setItem: (key, value) => SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }),
        removeItem: SecureStore.deleteItemAsync,
      },
      autoRefreshToken: false,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
  return client;
}

export function registerAccount(email: string, password: string) {
  prepareAuthCrypto();
  return accountClient().auth.signUp({ email, password });
}

type Provider = "apple" | "google";
type SocialSignInResult = AuthError | "unavailable" | "cancelled" | "failed" | null;
const authRedirect = "bulgarity://auth/callback";

export async function signInWithProvider(provider: Provider): Promise<SocialSignInResult> {
  const response = await fetch(supabaseUrl + "/auth/v1/settings", { headers: { apikey: supabasePublishableKey } });
  if (!response.ok) return "failed";
  const settings: { external?: Partial<Record<Provider, boolean>> } = await response.json();
  if (settings.external?.[provider] === false) return "unavailable";
  const { auth } = accountClient();

  if (provider === "apple") {
    if (!await AppleAuthentication.isAvailableAsync()) return "unavailable";
    const nonce = randomUUID();
    const hashedNonce = await digestStringAsync(CryptoDigestAlgorithm.SHA256, nonce);
    try {
      const { identityToken } = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashedNonce,
      });
      if (!identityToken) return "failed";
      const { error } = await auth.signInWithIdToken({ provider, token: identityToken, nonce });
      return error;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ERR_REQUEST_CANCELED") return "cancelled";
      throw error;
    }
  }

  prepareAuthCrypto();
  const { data, error } = await auth.signInWithOAuth({
    provider, options: { redirectTo: authRedirect, skipBrowserRedirect: true },
  });
  if (error) return error;
  const browser = await openAuthSessionAsync(data.url, authRedirect);
  if (browser.type !== "success") return "cancelled";
  if (browser.url.split(/[?#]/, 1)[0] !== authRedirect) return "failed";
  const params = new URL(browser.url).searchParams;
  if (params.get("error")) return params.get("error") === "access_denied" ? "cancelled" : "failed";
  const code = params.get("code");
  if (!code) return "failed";
  return (await auth.exchangeCodeForSession(code)).error;
}

export function useAccount() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const { auth } = accountClient();
    const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    function updateRefresh(state: typeof AppState.currentState) {
      if (state === "active") void auth.startAutoRefresh();
      else void auth.stopAutoRefresh();
    }
    updateRefresh(AppState.currentState);
    const appState = AppState.addEventListener("change", updateRefresh);
    return () => {
      appState.remove();
      subscription.unsubscribe();
      void auth.stopAutoRefresh();
    };
  }, []);

  return user;
}
