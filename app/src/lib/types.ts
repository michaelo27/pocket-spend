/** Shared client types (mirrors backend guardian types). */

export type Band = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Factor {
  id: string; points: number; severity: string;
  title: string; explanation: string; evidence: Record<string, unknown>;
}

export interface Assessment {
  assessmentId: string; messageHash?: string; band: Band; score: number;
  confidence: string; factors: Factor[]; missingData: string[];
  createdAt: string; expiresAt: string; scoringVersion: number;
  sensitivity: string; source: string; stale: boolean; limitedData: boolean;
  overrideApplied?: string;
}

export interface TxSummary {
  programs: string[];
  transfers: Array<{ mint: string; amountBaseUnits: string; fromOwner: boolean; to: string }>;
  approvals: Array<{ mint: string; delegate: string; amountBaseUnits: string; isMaxU64: boolean; delegateKnown: boolean }>;
  revokes: Array<{ mint: string; delegate: string }>;
  setAuthorities: Array<{ mint: string; newAuthority: string; authorityType: 'mint' | 'freeze' | 'accountOwner'; known: boolean; mintHeld: boolean }>;
  closes: Array<{ account: string; ownedByUser: boolean }>;
  hasMemo: boolean; hasAtaCreation: boolean; hasLookupTable: boolean;
  unknownAccountsInLut: boolean; recipientNeverSeen: boolean;
  transferPctOfBalance?: number;
  existingDelegates?: Array<{ mint: string; delegate: string; delegatedAmount: string; known: boolean; unlimited: boolean }>;
  frozenAccounts?: number;
}

/** Widget snapshot schema v2 (§6.3). String decimals — never floats for money. */
export interface WidgetSnapshot {
  schemaVersion: 2;
  fiatCode: string;
  totalFiat: string;
  availableFiat: string;
  change24hPct: string;
  updatedAt: string;
  state: 'LOADING' | 'READY' | 'STALE' | 'OFFLINE' | 'NO_WALLET' | 'ERROR' | 'ALERT';
  hideBalance: boolean;
  walletShort: string;
  shield: { status: 'PROTECTED' | 'ALERT'; unreadAlerts: number };
  quarantinedCount: number;
  stale: boolean;
  reference: boolean;
}
