export interface Cultivar {
  id: number;
  name: string;
  pmsPodium: number;
  pmsGolden: number;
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
  pureAndViableSeedsPerM2: number;
  pureAndViableSeedsPerLinearM: number;
  establishedPlantsPerM2: number;
  establishedPlantsPerLinearM: number;
  investmentPerHectare: number;
}
