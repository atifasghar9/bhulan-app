// Kept free of imports so the demo data can use it without loading the app's API.
type Kind = 'vaccine' | 'medicine' | 'other'

/** Standard schedules by bird age (days). A starting point: the farm's vet should confirm. */
export const SCHEDULES: Record<'broiler' | 'layer', { day: number; kind: Kind; name: string; method: string }[]> = {
  broiler: [
    { day: 1, kind: 'medicine', name: 'Glucose + multivitamin', method: 'Drinking water, days 1 to 3' },
    { day: 5, kind: 'vaccine', name: 'ND + IB live (Newcastle + Bronchitis)', method: 'Eye / nose drop' },
    { day: 8, kind: 'vaccine', name: 'ND + AI (H9) killed', method: 'Injection under the skin' },
    { day: 12, kind: 'vaccine', name: 'IBD (Gumboro) intermediate', method: 'Drinking water' },
    { day: 14, kind: 'medicine', name: 'Coccidiosis check / anticoccidial', method: 'Drinking water if needed' },
    { day: 18, kind: 'vaccine', name: 'ND LaSota booster', method: 'Drinking water' },
    { day: 21, kind: 'vaccine', name: 'IBD (Gumboro) booster', method: 'Drinking water' },
    { day: 24, kind: 'medicine', name: 'Liver tonic + vitamins', method: 'Drinking water, 3 days' },
  ],
  layer: [
    { day: 1, kind: 'vaccine', name: "Marek's (check hatchery record)", method: 'Hatchery injection' },
    { day: 5, kind: 'vaccine', name: 'ND + IB live', method: 'Eye / nose drop' },
    { day: 10, kind: 'vaccine', name: 'IBD (Gumboro) intermediate', method: 'Drinking water' },
    { day: 18, kind: 'vaccine', name: 'IBD (Gumboro) booster', method: 'Drinking water' },
    { day: 21, kind: 'vaccine', name: 'ND LaSota', method: 'Drinking water' },
    { day: 28, kind: 'vaccine', name: 'Fowl pox', method: 'Wing web' },
    { day: 42, kind: 'vaccine', name: 'ND + IB booster', method: 'Drinking water' },
    { day: 56, kind: 'medicine', name: 'Deworming', method: 'Drinking water' },
    { day: 70, kind: 'vaccine', name: 'ND + AI (H9) killed', method: 'Injection' },
    { day: 84, kind: 'vaccine', name: 'Infectious coryza killed', method: 'Injection' },
    { day: 112, kind: 'vaccine', name: 'ND + IB + EDS killed (before lay)', method: 'Injection' },
    { day: 119, kind: 'medicine', name: 'Deworming before lay', method: 'Drinking water' },
    ...Array.from({ length: 7 }, (_, i) => ({ day: 168 + i * 56, kind: 'vaccine' as const, name: 'ND LaSota booster (in lay)', method: 'Drinking water, every 8 weeks' })),
    ...Array.from({ length: 4 }, (_, i) => ({ day: 196 + i * 84, kind: 'medicine' as const, name: 'Deworming (in lay)', method: 'Drinking water, every 12 weeks' })),
  ],
}

