export interface FormState {
  cultivarName: string;
  cultivarStandard: string; // a standard id, 'other', or '' when unselected
  customPMS: string | null;
  plantationMethod: 'throw' | 'inline' | '';
  plantationLineSpacing: string;
  purityPoint: string;
  viability: string;
  germination: string;
  weightPerHectare: string;
  pricePerKg: string;
  // 'target' asks for established plants and derives weightPerHectare from them.
  quantityMode: 'weight' | 'target';
  plantTarget: string;
}

export interface Result {
  pureAndViableSeedsPerM2: string;
  pureAndViableSeedsPerLinearM: string;
  establishedPlantsPerM2: string;
  establishedPlantsPerLinearM: string;
  investmentPerHectare: string;
  pms: string;
}

export interface AreaResult {
  areaHa: number;
  totalSeeds: number;
  totalInvestment: number;
}

