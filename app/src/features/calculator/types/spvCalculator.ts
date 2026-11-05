export interface FormState {
  cultivarName: string;
  cultivarStandard: string; // id de padrão, 'other', ou '' sem seleção
  customPMS: string | null;
  plantationMethod: 'throw' | 'inline' | '';
  plantationLineSpacing: string;
  purityPoint: string;
  viability: string;
  germination: string;
  weightPerHectare: string;
  pricePerKg: string;
  /** 'target' pede plantas estabelecidas e deriva weightPerHectare delas. */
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

