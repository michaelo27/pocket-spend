/**
 * MWA wallet client (§5.7, §3E).
 * ⚠️ VERIFY current MWA method names at install time (signAndSendTransactions
 * vs signTransactions) against the installed @solana-mobile/wallet-adapter.
 * Auth token → expo-secure-store (Keystore). Address/name → AsyncStorage.
 * Private keys NEVER enter the app.
 */

import * as SecureStore from 'expo-secure-store';

const AUTH_KEY = 'mwa_auth_token';

export const walletClient = {
  async getStoredAuthToken(): Promise<string | null> {
    return SecureStore.getItemAsync(AUTH_KEY);
  },
  async storeAuthToken(token: string) {
    await SecureStore.setItemAsync(AUTH_KEY, token);
  },
  async clearAuthToken() {
    await SecureStore.deleteItemAsync(AUTH_KEY);
  },
  /**
   * Connect via MWA transact session. Implemented against the Solana Mobile
   * template's wallet adapter in the generated project; stubbed here so the
   * repo builds standalone. Replace with the template's useWallet hook.
   */
  async connect(): Promise<{ address: string; walletName: string; authToken: string }> {
    throw new Error('Wire to Solana Mobile template wallet adapter (see docs/ARCHITECTURE.md)');
  },
  async reauthorize(): Promise<boolean> {
    const token = await this.getStoredAuthToken();
    return !!token; // full reauthorize via MWA in template wiring
  },
  async deauthorize() {
    await this.clearAuthToken();
  },
  /** Called ONLY from SigningGateway. */
  async signAndSend(_payload: unknown): Promise<string> {
    throw new Error('Wire to MWA signAndSendTransactions (SigningGateway only)');
  },
};
