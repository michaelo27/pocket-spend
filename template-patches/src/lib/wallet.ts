/**
 * Wallet adapter (template + standalone).
 *
 * Inside the Solana Mobile template, `src/app/spend/index.tsx` registers:
 *   - addressProvider ← useMobileWallet().account.address
 *   - disconnect      ← useMobileWallet().disconnect
 *   - signExecutor    ← builds the kit message and sends it through the wallet
 *
 * Outside the template (standalone type-check), every method throws with a
 * clear message. Signing still flows ONLY through SigningGateway.
 */

let addressProvider: (() => string | null) | null = null;
let disconnectFn: (() => Promise<void>) | null = null;
let signExecutor: ((mwaPayload: unknown) => Promise<string>) | null = null;

export const walletClient = {
  /** Called by the template route once on mount. */
  registerTemplateAdapter(adapters: {
    address: () => string | null;
    disconnect: () => Promise<void>;
    sign: (mwaPayload: unknown) => Promise<string>;
  }) {
    addressProvider = adapters.address;
    disconnectFn = adapters.disconnect;
    signExecutor = adapters.sign;
  },

  /** Managed inside the template UI via useMobileWallet().account.address */
  getAddress(): string | null {
    return addressProvider?.() ?? null;
  },

  async storeAuthToken(_token: string) { /* template manages the session — no parallel token storage */ },
  async getStoredAuthToken(): Promise<string | null> { return null; },
  async reauthorize(): Promise<boolean> { return !!addressProvider?.(); },
  async deauthorize() { await disconnectFn?.(); },

  /** connect() is owned by the template's UI; we never open a wallet session from here. */
  async connect(): Promise<never> {
    throw new Error('Connect is handled by the template wallet UI (WalletUiConnectButton).');
  },

  /** Called ONLY from SigningGateway. */
  async signAndSend(mwaPayload: unknown): Promise<string> {
    if (!signExecutor) {
      throw new Error('No template wallet adapter registered — open the app within the Solana Mobile template.');
    }
    return signExecutor(mwaPayload);
  },
};
