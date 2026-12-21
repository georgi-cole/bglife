import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { CryptoDigestAlgorithm, digest, getRandomValues, randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";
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
        getItem: SecureStore.getItemAsync,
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

export type Account = { ready: boolean; user: User | null };

export function useAccount(): Account {
  const [account, setAccount] = useState<Account>({ ready: false, user: null });

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const { auth } = accountClient();
    const { data: { subscription } } = auth.onAuthStateChange((_event, session) => {
      setAccount({ ready: true, user: session?.user ?? null });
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

  return account;
}
