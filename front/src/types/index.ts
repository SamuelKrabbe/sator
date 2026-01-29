export interface Cultivar {
  id: string;
  name: string;
  pmsPodium: string;
  pmsGolden: string;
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
