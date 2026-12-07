/**
 * Plain-English copy — Pocket Spend v3.0 §3C.8
 * Every factor maps to one sentence + optional "Learn more".
 * Copy lives here (single localizable source). No jargon in primary text.
 */

export interface FactorCopy { title: string; explanation: string; learnMore: string }

export const COPY: Record<string, FactorCopy> = {
  MINT_AUTHORITY_ACTIVE: {
    title: 'Creator can make more of this token',
    explanation: 'This token’s creator can create more of it at any time, which can lower its value.',
    learnMore: 'Mint authority is a key that can increase the token supply. Many legitimate tokens revoke it after launch. Canonical coins (like USDC) are exempt from the penalty but this fact is still shown.',
  },
  FREEZE_AUTHORITY_ACTIVE: {
    title: 'Issuer can freeze this token',
    explanation: 'The issuer of this token can freeze it in your wallet, which would lock your funds.',
    learnMore: 'Freeze authority can lock token accounts. Some regulated stablecoins keep it by design; for other tokens it is a risk signal.',
  },
  DANGEROUS_EXTENSION: {
    title: 'Someone else can move this token',
    explanation: 'Someone other than you can move this token out of your wallet at any time.',
    learnMore: 'This token uses a Token-2022 extension (permanent delegate, transfer hook, or similar) that gives another party control over transfers.',
  },
  TOKEN_AGE_LT_24H: {
    title: 'Very new token',
    explanation: 'This token was created less than 24 hours ago. New tokens carry higher scam risk.',
    learnMore: 'Token age is measured from pool creation / listing date.',
  },
  TOKEN_AGE_LT_7D: {
    title: 'New token',
    explanation: 'This token was created less than 7 days ago.',
    learnMore: 'Newer tokens have less track record and thinner markets.',
  },
  TOKEN_AGE_LT_30D: {
    title: 'Relatively new token',
    explanation: 'This token was created less than 30 days ago.',
    learnMore: 'Age alone does not make a token unsafe; it is one signal among many.',
  },
  LIQUIDITY_LT_5K: {
    title: 'Very little market money',
    explanation: 'There is very little money in the market for this token. You may not be able to sell it at a fair price.',
    learnMore: 'Liquidity is the total USD value in trading pools. Low liquidity means large sells can crash the price.',
  },
  LIQUIDITY_LT_50K: {
    title: 'Low liquidity',
    explanation: 'There is little money in the market for this token, so its price can move sharply.',
    learnMore: 'Liquidity is the total USD value in trading pools.',
  },
  LIQUIDITY_LT_250K: {
    title: 'Thin liquidity',
    explanation: 'The market for this token is relatively thin.',
    learnMore: 'Liquidity is the total USD value in trading pools.',
  },
  POSITION_VS_POOL: {
    title: 'Your holding is large vs. the market',
    explanation: 'Your holding is more than 10% of the market’s total money for this token. Selling could move the price a lot.',
    learnMore: 'Position value divided by pool reserve.',
  },
  VOLUME_LIQUIDITY_HIGH: {
    title: 'Unusual trading volume',
    explanation: 'Trading volume is very high compared with the market size, which can indicate wash activity.',
    learnMore: '24h volume divided by liquidity. Very high ratios can be artificial.',
  },
  TOP10_GT_50: {
    title: 'Few wallets hold most of this token',
    explanation: 'A small number of wallets hold most of this token. Their sales could crash the price.',
    learnMore: 'Top-10 holder share, excluding pools, program vaults, and the incinerator.',
  },
  TOP10_GT_30: {
    title: 'Holder concentration is high',
    explanation: 'A small number of wallets hold a large share of this token.',
    learnMore: 'Top-10 holder share, excluding pools, program vaults, and the incinerator.',
  },
  SELL_PRESSURE: {
    title: 'Most recent trades are sells',
    explanation: 'Most recent trades are sells, which can push the price down.',
    learnMore: 'Sell share of recent pool trades (50+ trades required for this signal).',
  },
  PRICE_DROP_1H: {
    title: 'Price fell sharply in the last hour',
    explanation: 'This token’s price has fallen by more than half in the last hour.',
    learnMore: 'Measured from 1h price candles.',
  },
  PRICE_DROP_24H: {
    title: 'Price fell sharply in the last day',
    explanation: 'This token’s price has fallen by more than half in the last 24 hours.',
    learnMore: 'Measured from 24h price change.',
  },
  TOP_TRADER_CONCENTRATION: {
    title: 'Trading is dominated by a few wallets',
    explanation: 'A few wallets account for most recent trading in this token.',
    learnMore: 'Top-3 trader share of recent volume. Plan-dependent signal.',
  },
  IMPERSONATION: {
    title: 'This looks like a fake of a well-known coin',
    explanation: 'This token uses the name of a well-known coin, but it is not that coin. Treat it as a fake.',
    learnMore: 'The symbol matches a canonical CoinGecko coin, but the mint address differs from the canonical mint.',
  },
  NO_LISTING_NO_POOLS: {
    title: 'No market listing found',
    explanation: 'We could not find this token listed in market data, so we cannot verify its market.',
    learnMore: 'No CoinGecko listing and no trading pools were found.',
  },
  UNLIMITED_DELEGATE_UNKNOWN: {
    title: 'You would allow an unknown address to spend all of this token',
    explanation: 'You would be allowing an unknown address to spend all of this token from your wallet.',
    learnMore: 'An approval (delegate) at or above your full balance, or the maximum value, to an address Pocket Spend does not recognize.',
  },
  DELEGATE_UNKNOWN: {
    title: 'Approval to an unknown address',
    explanation: 'This transaction approves an address Pocket Spend does not recognize to move some of this token.',
    learnMore: 'SPL approvals (delegates) let another address move tokens from your account until revoked.',
  },
  SET_AUTHORITY_UNKNOWN: {
    title: 'Control of this token would change hands',
    explanation: 'This transaction would change who controls this token to an address Pocket Spend does not recognize.',
    learnMore: 'Authority changes (mint/freeze/owner) are powerful. Revoke approvals you no longer need.',
  },
  UNKNOWN_PROGRAM: {
    title: 'Unrecognized program in this transaction',
    explanation: 'This transaction uses a program Pocket Spend does not recognize.',
    learnMore: 'Programs outside the known allowlist (System, SPL Token, Token-2022, ATA, Memo, Compute Budget) add risk.',
  },
  CLOSE_NOT_OWNED: {
    title: 'Closing an account you do not own',
    explanation: 'This transaction closes an account that is not yours.',
    learnMore: 'Closing accounts you do not own can be part of unexpected flows.',
  },
  TRANSFER_NEVER_SEEN_LARGE: {
    title: 'Large transfer to a new recipient',
    explanation: 'You are sending more than half your balance to an address you have never paid before.',
    learnMore: 'First-time recipients above 50% of balance get extra scrutiny.',
  },
  TRANSFER_NEVER_SEEN: {
    title: 'Sending to a new recipient',
    explanation: 'This recipient has not received from you before.',
    learnMore: 'First-time recipients are a common scam pattern; double-check the address.',
  },
  INSUFFICIENT_DATA: {
    title: 'We could not check everything',
    explanation: 'We could not check everything about this token, so we are showing the safer warning level.',
    learnMore: 'Missing data raises the risk level. Unknown is not safe.',
  },
  NO_MARKET_DATA: {
    title: 'No market data for this token',
    explanation: 'This token has no market data (for example, a devnet or brand-new token), so we are showing the safer warning level.',
    learnMore: 'Without market data we cannot verify liquidity, age, or holders.',
  },
  REVOKE_PROTECTIVE: {
    title: 'Protective action',
    explanation: 'This removes an approval. Revoking is a safe, protective action.',
    learnMore: 'Revoke removes a delegate’s ability to move your tokens.',
  },
  ATA_CREATION: {
    title: 'Recipient needs a new token account',
    explanation: 'The recipient does not have a token account for this token yet, so one will be created. You cover the small rent cost.',
    learnMore: 'Associated Token Accounts are the standard per-wallet token accounts.',
  },
  MEMO_MISSING: {
    title: 'No memo on this payment',
    explanation: 'This payment has no memo, so it may be harder to match to a request.',
    learnMore: 'Memos help match on-chain payments to payment requests.',
  },
  LUT_UNKNOWN: {
    title: 'Transaction uses an address lookup table',
    explanation: 'This transaction uses a lookup table with accounts Pocket Spend does not recognize.',
    learnMore: 'Versioned transactions can reference accounts via lookup tables.',
  },
  FROZEN_ACCOUNT: {
    title: 'A token account is frozen',
    explanation: 'One of your token accounts is frozen and cannot be spent.',
    learnMore: 'Frozen accounts are excluded from spendable value.',
  },
  EXISTING_UNLIMITED_DELEGATE: {
    title: 'An unknown address can already spend all of this token',
    explanation: 'An unknown address already has approval to spend all of this token from your wallet. Consider revoking it.',
    learnMore: 'Existing delegates are read from your token accounts on-chain.',
  },
  EXISTING_DELEGATE_UNKNOWN: {
    title: 'Existing approval to an unknown address',
    explanation: 'An unknown address already has approval to move some of this token from your wallet.',
    learnMore: 'Existing delegates are read from your token accounts on-chain.',
  },
  CANONICAL_FACT: {
    title: 'Known coin — fact reported',
    explanation: 'This is a well-known coin. Its issuer controls are reported as facts but do not add risk points.',
    learnMore: 'Canonical mints come from CoinGecko platform mapping with a static fallback list.',
  },
  CHECKED_CLEAN: {
    title: 'Checked: no warning signs found',
    explanation: 'Checked: no warning signs found.',
    learnMore: 'All available checks passed. This is a heuristic, not a guarantee.',
  },
};
