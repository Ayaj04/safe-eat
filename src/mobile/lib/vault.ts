import * as SecureStore from "expo-secure-store";
import * as FileSystem from "expo-file-system/legacy";
import * as Crypto from "expo-crypto";
import { gcm } from "@noble/ciphers/aes";
import {
  bytesToHex,
  hexToBytes,
  utf8ToBytes,
  bytesToUtf8,
} from "@noble/ciphers/utils";
import { Platform } from "react-native";
const memory = new Map<string, string>();
export async function secretGet(key: string) {
  return Platform.OS === "web"
    ? (memory.get(key) ?? null)
    : SecureStore.getItemAsync(key);
}
export async function secretSet(key: string, value: string) {
  if (Platform.OS === "web") {
    memory.set(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
export async function secretDelete(key: string) {
  if (Platform.OS === "web") memory.delete(key);
  else await SecureStore.deleteItemAsync(key);
}
function validOwner(owner: string) {
  if (!/^[a-zA-Z0-9-]+$/.test(owner)) throw new Error("Invalid cache owner");
  return owner;
}
async function keyFor(owner: string) {
  const keyName = "vault-" + validOwner(owner);
  let key = await secretGet(keyName);
  if (!key) {
    key = bytesToHex(await Crypto.getRandomBytesAsync(32));
    await secretSet(keyName, key);
  }
  return hexToBytes(key);
}
export async function vaultRead<T>(owner: string): Promise<T | null> {
  if (Platform.OS === "web") {
    const value = memory.get("cache-" + owner);
    return value ? JSON.parse(value) : null;
  }
  const path =
    FileSystem.documentDirectory + "cache-" + validOwner(owner) + ".json";
  if (!(await FileSystem.getInfoAsync(path)).exists) return null;
  const { nonce, data } = JSON.parse(await FileSystem.readAsStringAsync(path));
  return JSON.parse(
    bytesToUtf8(
      gcm(await keyFor(owner), hexToBytes(nonce)).decrypt(hexToBytes(data)),
    ),
  );
}
export async function vaultWrite(owner: string, value: unknown) {
  if (Platform.OS === "web") {
    memory.set("cache-" + owner, JSON.stringify(value));
    return;
  }
  const nonce = await Crypto.getRandomBytesAsync(12),
    data = gcm(await keyFor(owner), nonce).encrypt(
      utf8ToBytes(JSON.stringify(value)),
    );
  const path =
    FileSystem.documentDirectory + "cache-" + validOwner(owner) + ".json";
  await FileSystem.writeAsStringAsync(
    path,
    JSON.stringify({ nonce: bytesToHex(nonce), data: bytesToHex(data) }),
  );
}
export async function vaultClear(owner: string) {
  if (Platform.OS === "web") memory.delete("cache-" + owner);
  else
    await FileSystem.deleteAsync(
      FileSystem.documentDirectory + "cache-" + validOwner(owner) + ".json",
      { idempotent: true },
    );
  await secretDelete("vault-" + owner);
}
