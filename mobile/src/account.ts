import "react-native-url-polyfill/auto";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { supabasePublishableKey, supabaseUrl } from "../../src/supabaseConfig.ts";

let client: SupabaseClient | undefined;

export function accountClient() {
  return client ??= createClient(supabaseUrl, supabasePublishableKey, {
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
