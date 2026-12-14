// GT (GTMP) Client Configuration — UNLIMITED (no RAGE unsupported) for heavy servers
// Fully independent GT engine — removes 100MB car limit and TXD crash
export const STARK_CLIENT_VARS = {
  // UNLIMITED — بر اساس سورس واقعی (pool-sizes-state + PatchStreamingPreparation)
  // سقف ytd در فورک GT به 2048MB پچ شده (خط FatalError سخت‌کد 100MB)
  // پول‌های TxdStore هم additive تا +150k → سرورهای RP سنگین بدون کرش
  txdPoolSize: 105500,          // پایه فورک + افزایش از CitizenFX.ini
  streamingMemory: 8192,        // MB — ytd/ytf های سنگین EUP و ماشین
  streamingRequestBudget: 3000, // استریم موازی بالا
  pedPoolSize: 8192,            // NPC/پلیر/EUP
  vehiclePoolSize: 8192,        // ماشین اددونی
  assetPoolSize: 16384,
  maxResourcePageMB: 2048,      // سقف صفحه ytd بعد از پچ فورک
  extraMemory: true,
  highDetailStreaming: true,
}

export function generateCitizenConfig(gtaPath: string, overrides?: Partial<typeof STARK_CLIENT_VARS>) {
  const cfg = { ...STARK_CLIENT_VARS, ...overrides }
  return `# GT (GTMP) Client Config — Auto-generated — UNLIMITED RAGE
# Creator: Amirhossein Azadegan — https://amirazadegan.ir
# Removes: txdPoolSize limit, unsupported by RAGE (>100MB), streaming crash
# GT default 30K — set via launcher Settings

txdPoolSize ${cfg.txdPoolSize}
streamingMemory ${cfg.streamingMemory}
streamingRequestBudget ${cfg.streamingRequestBudget}
pedPoolSize ${cfg.pedPoolSize}
vehiclePoolSize ${cfg.vehiclePoolSize}
assetPoolSize ${cfg.assetPoolSize}

# RAGE overrides — allow huge ytd/ytf
seta rge_extremeMode 1
seta stark_txdPoolSize "${cfg.txdPoolSize}"
seta stark_streamingMemory "${cfg.streamingMemory}"
seta stark_unlimited 1
`
}

export const TXD_PRESETS = [
  { label: 'استاندارد (105K)', value: 105500, desc: 'پایه فورک — سرورهای سبک' },
  { label: 'سنگین RP (150K)', value: 150000, desc: 'پیشنهادی — EUP کامل + 300 ماشین' },
  { label: 'نامحدود (200K)', value: 200000, desc: '1000+ ماشین/MLO سنگین — رم 32GB' },
] as const
