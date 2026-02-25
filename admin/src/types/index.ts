export interface Cultivar {
  id: string;
  name: string;
  pms_podium: string;
  pms_golden: string;
  created_at: string;
  updated_at: string;
}

export interface CultivarDetails {
  growthForm: string;

  height: {
    minCm: number;
    maxCm: number;
  };

  usage: string;

  rainfallRequirement: {
    minMmPerYear: number;
  };

  dryMatterProtein: {
    minPercent: number;
    maxPercent: number;
  };

  sowingDepth: {
    minCm: number;
    maxCm: number;
  };

  growthCycle: string;

  forageProduction: {
    minTonMsHaYear: number;
    maxTonMsHaYear: number;
  };

  indicators: {
    soilFertility: number;       // 0–20
    digestibility: number;       // 0–20
    palatability: number;        // 0–20
    droughtTolerance: number;    // 0–20
    coldTolerance: number;       // 0–20
    spittlebugTolerance: number; // 0–20
  };
}

export interface FormState {
  cultivarName: string;
  cultivarLine: 'podium' | 'golden' | '';
  plantationMethod: 'throw' | 'inline' | '';
  plantationLineSpacing: string;
  purityPoint: string;
  viability: string;
  germination: string;
  weightPerHectare: string;
  pricePerKg: string;
}

export interface Result {
  pureAndViableSeedsPerM2: string;
  pureAndViableSeedsPerLinearM: string;
  establishedPlantsPerM2: string;
  establishedPlantsPerLinearM: string;
  investmentPerHectare: string;
}
