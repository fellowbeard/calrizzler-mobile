import { createContext, ReactNode, useEffect, useState } from "react";

import { ApiError, apiFetch, errorMessage } from "@/api/client";
import type { Account } from "@/types/account";
import type { User } from "@/types/user";

import { getToken, saveToken, removeToken } from "./tokenStorage";

type AuthContextType = {
  token: string | null;
  user: User | null;
  account: Account | null;
  isLoading: boolean;
  sessionError: string;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  refreshUser: () => Promise<void>;
  retrySession: () => Promise<void>;
  updateAccount: (account: Account) => void;
};

export const AuthContext = createContext<AuthContextType | null>(null);

type AuthProviderProps = {
  children: ReactNode;
};

export function AuthProvider({ children }: AuthProviderProps) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState("");

  async function loadCurrentSession() {
    const [currentUser, currentAccount] = await Promise.all([
      apiFetch<User>("/api/v1/me"),
      apiFetch<Account>("/api/v1/account"),
    ]);

    if (currentUser.account_id !== currentAccount.id) {
      throw new Error("Unable to verify your business account.");
    }

    setUser(currentUser);
    setAccount(currentAccount);
  }

  async function refreshAccount() {
    const currentAccount = await apiFetch<Account>("/api/v1/account");

    setAccount(currentAccount);
  }

  async function refreshUser() {
    const currentUser = await apiFetch<User>("/api/v1/me");

    setUser(currentUser);
  }

  function updateAccount(updatedAccount: Account) {
    setAccount((previous) =>
      previous?.id === updatedAccount.id ? updatedAccount : previous
    );
  }

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const storedToken = await getToken();

        if (!active || !storedToken) return;

        setToken(storedToken);

        const [currentUser, currentAccount] = await Promise.all([
          apiFetch<User>("/api/v1/me"),
          apiFetch<Account>("/api/v1/account"),
        ]);

        if (!active) return;

        if (currentUser.account_id !== currentAccount.id) {
          throw new Error("Unable to verify your business account.");
        }

        setUser(currentUser);
        setAccount(currentAccount);
      } catch (error) {
        if (!active) return;

        if (error instanceof ApiError && error.status === 401) {
          await removeToken();

          if (!active) return;

          setToken(null);
          setUser(null);
          setAccount(null);
        } else {
          setSessionError(
            errorMessage(error, "Unable to restore your session.")
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, []);

  async function retrySession() {
    setIsLoading(true);
    setSessionError("");

    try {
      await loadCurrentSession();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await signOut();
      } else {
        setSessionError(errorMessage(error, "Unable to restore your session."));
      }
    } finally {
      setIsLoading(false);
    }
  }

  async function signIn(newToken: string) {
    setSessionError("");

    try {
      await saveToken(newToken);
      await loadCurrentSession();

      setToken(newToken);
    } catch (error) {
      await removeToken();

      setToken(null);
      setUser(null);
      setAccount(null);

      throw error;
    }
  }

  async function signOut() {
    await removeToken();

    setToken(null);
    setUser(null);
    setAccount(null);
    setSessionError("");
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        account,
        isLoading,
        sessionError,
        signIn,
        signOut,
        refreshAccount,
        refreshUser,
        retrySession,
        updateAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
