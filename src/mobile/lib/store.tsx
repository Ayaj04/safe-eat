import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";
import * as Network from "expo-network";
import * as Crypto from "expo-crypto";
import {
  analyze,
  emptyProfile,
  profileSchema,
  type Analysis,
  type IngredientInput,
  type Product,
  type Profile,
} from "@safeeat/core";
import { api, setSession, clearSession } from "./api";
import {
  secretGet,
  secretSet,
  vaultRead,
  vaultWrite,
  vaultClear,
} from "./vault";
export type Cache = {
  profile: Profile;
  baseVersion: number;
  dirtyProfile: boolean;
  analyses: Analysis[];
  pending: string[];
  deleted: string[];
  products: Product[];
};
const blank = (): Cache => ({
  profile: emptyProfile,
  baseVersion: 1,
  dirtyProfile: false,
  analyses: [],
  pending: [],
  deleted: [],
  products: [],
});
type Model = {
  ready: boolean;
  owner: string | null;
  online: boolean;
  cache: Cache;
  syncing: boolean;
  notice: string;
  setNotice: (s: string) => void;
  guest: () => Promise<void>;
  login: (email: string, password: string, signup: boolean) => Promise<void>;
  logout: () => Promise<void>;
  saveProfile: (p: Profile) => Promise<void>;
  reloadProfile: () => Promise<Profile>;
  addAnalysis: (i: IngredientInput) => Promise<Analysis>;
  deleteAnalysis: (id: string) => Promise<void>;
  cacheProducts: (p: Product[]) => Promise<void>;
  sync: () => Promise<void>;
  clearCache: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};
const Context = createContext<Model>(null!);
export const useApp = () => useContext(Context);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false),
    [owner, setOwner] = useState<string | null>(null),
    [cache, setCache] = useState<Cache>(blank),
    [online, setOnline] = useState(true),
    [syncing, setSyncing] = useState(false),
    [notice, setNotice] = useState("");
  const current = useRef(cache),
    ownerRef = useRef(owner),
    syncLock = useRef(false),
    writeQueue = useRef(Promise.resolve());
  function setOwnerBoth(value: string | null) {
    ownerRef.current = value;
    setOwner(value);
  }
  async function commit(next: Cache) {
    current.current = next;
    setCache(next);
    const user = ownerRef.current;
    if (user) {
      writeQueue.current = writeQueue.current
        .catch(() => {})
        .then(() => vaultWrite(user, next));
      await writeQueue.current;
    }
  }
  async function activate(id: string) {
    await writeQueue.current;
    const data = (await vaultRead<Cache>(id)) ?? blank();
    setOwnerBoth(id);
    current.current = data;
    setCache(data);
  }
  useEffect(() => {
    void (async () => {
      try {
        const id = await secretGet("owner");
        if (id) await activate(id);
      } catch {
        setNotice(
          "The encrypted cache could not be opened. Sign in or clear local data.",
        );
      } finally {
        setReady(true);
      }
    })();
    const network = Network.addNetworkStateListener((state) =>
      setOnline(!!state.isConnected && state.isInternetReachable !== false),
    );
    void Network.getNetworkStateAsync().then((s) =>
      setOnline(!!s.isConnected && s.isInternetReachable !== false),
    );
    return () => network.remove();
  }, []);
  async function sync() {
    const user = ownerRef.current;
    if (!user || user === "guest" || !online || syncLock.current) return;
    syncLock.current = true;
    setSyncing(true);
    try {
      for (const id of [...current.current.deleted]) {
        await api("/analyses/" + id, { method: "DELETE" });
        if (ownerRef.current !== user) return;
        await commit({
          ...current.current,
          deleted: current.current.deleted.filter((x) => x !== id),
        });
      }
      if (current.current.dirtyProfile) {
        const local = current.current.profile;
        const saved = await api<Profile>("/me/profile", {
          method: "PUT",
          body: { ...local, version: current.current.baseVersion },
        });
        if (ownerRef.current !== user) return;
        await commit({
          ...current.current,
          profile:
            current.current.profile === local ? saved : current.current.profile,
          baseVersion: saved.version,
          dirtyProfile: current.current.profile !== local,
        });
      } else {
        const remote = await api<Profile>("/me/profile");
        if (ownerRef.current !== user) return;
        if (!current.current.dirtyProfile)
          await commit({
            ...current.current,
            profile: remote,
            baseVersion: remote.version,
          });
      }
      for (const id of [...current.current.pending]) {
        const a = current.current.analyses.find((x) => x.id === id);
        if (!a) continue;
        const saved = await api<Analysis>("/analyses", {
          method: "POST",
          body: {
            id: a.id,
            createdAt: a.createdAt,
            profile: a.profile,
            input: a.input,
          },
        });
        if (ownerRef.current !== user) return;
        await commit({
          ...current.current,
          analyses: current.current.analyses.map((x) =>
            x.id === id ? saved : x,
          ),
          pending: current.current.pending.filter((x) => x !== id),
        });
      }
      const data = await api<{ analyses: Analysis[] }>("/history");
      if (ownerRef.current !== user) return;
      const merged = new Map(current.current.analyses.map((a) => [a.id, a]));
      for (const a of data.analyses)
        if (!current.current.deleted.includes(a.id)) merged.set(a.id, a);
      await commit({
        ...current.current,
        analyses: [...merged.values()]
          .filter((a) => !current.current.deleted.includes(a.id))
          .sort(
            (a, b) =>
              Number(current.current.pending.includes(b.id)) -
                Number(current.current.pending.includes(a.id)) ||
              b.createdAt.localeCompare(a.createdAt),
          )
          .slice(0, 200)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      });
      setNotice("Your profile and history are up to date.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      syncLock.current = false;
      setSyncing(false);
    }
  }
  useEffect(() => {
    if (ready && online && owner && owner !== "guest") void sync();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void sync();
    });
    const timer = setInterval(() => {
      if (online) void sync();
    }, 30000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [ready, online, owner]);
  async function login(email: string, password: string, signup: boolean) {
    const data = await api(signup ? "/auth/signup" : "/auth/signin", {
      method: "POST",
      body: { email, password },
      anonymous: true,
    });
    await setSession(data);
    await activate(data.user.id);
    if (!current.current.dirtyProfile)
      await commit({
        ...current.current,
        profile: data.profile,
        baseVersion: data.profile.version,
      });
    setNotice("Signed in. Your history is private to this account.");
  }
  async function logout() {
    const token = await secretGet("refresh");
    if (token && online) {
      try {
        await api("/auth/signout", {
          method: "POST",
          body: { refreshToken: token },
          anonymous: true,
        });
      } catch {
        setNotice(
          "Signed out locally. The remote session will expire automatically.",
        );
      }
    }
    const user = ownerRef.current;
    setOwnerBoth(null);
    await writeQueue.current;
    if (user) await vaultClear(user);
    await clearSession();
    current.current = blank();
    setCache(blank());
  }
  async function saveProfile(profile: Profile) {
    const next = profileSchema.parse({
      ...profile,
      version: current.current.profile.version + 1,
    });
    await commit({ ...current.current, profile: next, dirtyProfile: true });
    setNotice(
      "Profile saved. Previous results keep their original profile; re-analyze to update them.",
    );
    if (online) void sync();
  }
  async function reloadProfile() {
    const remote = await api<Profile>("/me/profile");
    await commit({
      ...current.current,
      profile: remote,
      baseVersion: remote.version,
      dirtyProfile: false,
    });
    return remote;
  }
  async function addAnalysis(input: IngredientInput) {
    if (current.current.pending.length >= 200)
      throw new Error(
        "Sync or delete some pending checks before adding another.",
      );
    const a = analyze(Crypto.randomUUID(), current.current.profile, input);
    const all = [a, ...current.current.analyses];
    const pending =
      ownerRef.current === "guest"
        ? current.current.pending
        : [...current.current.pending, a.id];
    const retained = all.filter((x) => pending.includes(x.id));
    for (const x of all)
      if (retained.length < 200 && !pending.includes(x.id)) retained.push(x);
    await commit({
      ...current.current,
      analyses: retained.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      pending,
    });
    if (online) void sync();
    return a;
  }
  async function deleteAnalysis(id: string) {
    await commit({
      ...current.current,
      analyses: current.current.analyses.filter((a) => a.id !== id),
      pending: current.current.pending.filter((x) => x !== id),
      deleted:
        ownerRef.current === "guest" ? [] : [...current.current.deleted, id],
    });
    if (online) void sync();
  }
  async function clearCache() {
    const user = ownerRef.current;
    if (!user) return;
    await writeQueue.current;
    await vaultClear(user);
    await commit({
      ...blank(),
      profile: current.current.profile,
      baseVersion: current.current.baseVersion,
      dirtyProfile: current.current.dirtyProfile,
    });
    setNotice(
      "Cached products and analyses removed from this device. Server history is unchanged.",
    );
  }
  async function deleteAccount() {
    await api("/account", {
      method: "DELETE",
      body: { confirmation: "DELETE" },
    });
    await logout();
  }
  return (
    <Context.Provider
      value={{
        ready,
        owner,
        cache,
        online,
        syncing,
        notice,
        setNotice,
        guest: async () => {
          await secretSet("owner", "guest");
          await activate("guest");
        },
        login,
        logout,
        saveProfile,
        reloadProfile,
        addAnalysis,
        deleteAnalysis,
        cacheProducts: async (products) => {
          const map = new Map(
            [...current.current.products, ...products].map((p) => [p.id, p]),
          );
          await commit({
            ...current.current,
            products: [...map.values()].slice(-40),
          });
        },
        sync,
        clearCache,
        deleteAccount,
      }}
    >
      {children}
    </Context.Provider>
  );
}
