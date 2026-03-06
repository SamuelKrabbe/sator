// import type { CultivarDetails } from '@/types/index';
//
// export const cultivarDetails: Record<string, CultivarDetails> = {
//   '1': {
//     growthForm: 'Cespitoso e decumbente',
//     height: { minCm: 60, maxCm: 90 },
//     usage: 'Pastoreio direto, consórcio com milho, cobertura de solo e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 11, maxPercent: 13 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 12, maxTonMsHaYear: 14 },
//     indicators: {
//       soilFertility: 10,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 20,
//       coldTolerance: 10,
//       spittlebugTolerance: 5,
//     },
//   },
//
//   '2': {
//     growthForm: 'Cespitoso e touceira',
//     height: { minCm: 100, maxCm: 150 },
//     usage: 'Pastoreio, consórcio com milho, cobertura de solo e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 8, maxPercent: 12 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 10, maxTonMsHaYear: 15 },
//     indicators: {
//       soilFertility: 10,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 10,
//       coldTolerance: 10,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '3': {
//     growthForm: 'Cespitoso, touceira e decumbente',
//     height: { minCm: 120, maxCm: 160 },
//     usage: 'Pastoreio direto, consórcio com humidícola no Pantanal.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 10, maxPercent: 12 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 15, maxTonMsHaYear: 20 },
//     indicators: {
//       soilFertility: 10,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 10,
//       coldTolerance: 10,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '4': {
//     growthForm: 'Ereto e cespitoso',
//     height: { minCm: 85, maxCm: 110 },
//     usage: 'Pastoreio consórcio com milho, cobertura de solo e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 11, maxPercent: 13 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 12, maxTonMsHaYear: 17 },
//     indicators: {
//       soilFertility: 13,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 13,
//       coldTolerance: 13,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '5': {
//     growthForm: 'Cespitoso',
//     height: { minCm: 50, maxCm: 70 },
//     usage: 'Pastoreio, consórcio com milho, cobertura de solo e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 12, maxPercent: 13 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 10, maxTonMsHaYear: 14 },
//     indicators: {
//       soilFertility: 10,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 10,
//       coldTolerance: 10,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '6': {
//     growthForm: 'Ereto e estolonífero',
//     height: { minCm: 30, maxCm: 55 },
//     usage: 'Pastoreio.',
//     rainfallRequirement: {
//       minMmPerYear: 600,
//     },
//     dryMatterProtein: { minPercent: 5, maxPercent: 7 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 7, maxTonMsHaYear: 8 },
//     indicators: {
//       soilFertility: 5,
//       digestibility: 13,
//       palatability: 13,
//       droughtTolerance: 20,
//       coldTolerance: 13,
//       spittlebugTolerance: 13,
//     },
//   },
//
//   '7': {
//     growthForm: 'Ereto e estolonífero',
//     height: { minCm: 40, maxCm: 70 },
//     usage: 'Pastoreio, consórcio com Marandú, Piatã, BRS Paiaguás e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 700,
//     },
//     dryMatterProtein: { minPercent: 6, maxPercent: 9 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 7, maxTonMsHaYear: 9 },
//     indicators: {
//       soilFertility: 5,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 20,
//       coldTolerance: 10,
//       spittlebugTolerance: 10,
//     },
//   },
//
//   '8': {
//     growthForm: 'Decumbente',
//     height: { minCm: 30, maxCm: 60 },
//     usage: 'Pastoreio, consórcio com Marandú, Piatã, Llanero e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 10, maxPercent: 16 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 8, maxTonMsHaYear: 12 },
//     indicators: {
//       soilFertility: 5,
//       digestibility: 10,
//       palatability: 10,
//       droughtTolerance: 20,
//       coldTolerance: 10,
//       spittlebugTolerance: 5,
//     },
//   },
//
//   '9': {
//     growthForm: 'Intermediário',
//     height: { minCm: 80, maxCm: 110 },
//     usage: 'Palhada, Ensilagem e Fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 12, maxPercent: 18 },
//     sowingDepth: { minCm: 2.5, maxCm: 5 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 8, maxTonMsHaYear: 20 },
//     indicators: {
//       soilFertility: 10,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 5,
//       coldTolerance: 5,
//       spittlebugTolerance: 5,
//     },
//   },
//
//   '10': {
//     growthForm: 'Cespitoso e decumbente',
//     height: { minCm: 50, maxCm: 70 },
//     usage: 'Pastoreio direto, consórcio com milho, cobertura de solo e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 10, maxPercent: 12 },
//     sowingDepth: { minCm: 2, maxCm: 4 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 10, maxTonMsHaYear: 15 },
//     indicators: {
//       soilFertility: 13,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 13,
//       coldTolerance: 13,
//       spittlebugTolerance: 5,
//     },
//   },
//
//   '11': {
//     growthForm: 'Touceira',
//     height: { minCm: 160, maxCm: 185 },
//     usage: 'Pastoreio, fenação e silagem.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 10, maxPercent: 16 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 25, maxTonMsHaYear: 28 },
//     indicators: {
//       soilFertility: 20,
//       digestibility: 13,
//       palatability: 13,
//       droughtTolerance: 5,
//       coldTolerance: 13,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '12': {
//     growthForm: 'Touceira',
//     height: { minCm: 150, maxCm: 200 },
//     usage: 'Pastoreio, fenação e silagem.',
//     rainfallRequirement: {
//       minMmPerYear: 900,
//     },
//     dryMatterProtein: { minPercent: 12, maxPercent: 18 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 12, maxTonMsHaYear: 33 },
//     indicators: {
//       soilFertility: 20,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 5,
//       coldTolerance: 20,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '13': {
//     growthForm: 'Cespitoso e touceira',
//     height: { minCm: 80, maxCm: 110 },
//     usage: 'Pastoreio, tropa, ovinos e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 12, maxPercent: 18 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 18, maxTonMsHaYear: 23 },
//     indicators: {
//       soilFertility: 13,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 5,
//       coldTolerance: 20,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '14': {
//     growthForm: 'Cespitoso e touceira',
//     height: { minCm: 90, maxCm: 120 },
//     usage: 'Pastoreio e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 950,
//     },
//     dryMatterProtein: { minPercent: 9, maxPercent: 13 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 16, maxTonMsHaYear: 20 },
//     indicators: {
//       soilFertility: 20,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 13,
//       coldTolerance: 20,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '15': {
//     growthForm: 'Touceira',
//     height: { minCm: 60, maxCm: 80 },
//     usage: 'Pastoreio e fenação.',
//     rainfallRequirement: {
//       minMmPerYear: 750,
//     },
//     dryMatterProtein: { minPercent: 9, maxPercent: 11 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 15, maxTonMsHaYear: 20 },
//     indicators: {
//       soilFertility: 13,
//       digestibility: 13,
//       palatability: 13,
//       droughtTolerance: 13,
//       coldTolerance: 13,
//       spittlebugTolerance: 20,
//     },
//   },
//
//   '16': {
//     growthForm: 'Touceira',
//     height: { minCm: 120, maxCm: 150 },
//     usage: 'Pastoreio, fenação e silagem.',
//     rainfallRequirement: {
//       minMmPerYear: 800,
//     },
//     dryMatterProtein: { minPercent: 12, maxPercent: 16 },
//     sowingDepth: { minCm: 1, maxCm: 2 },
//     growthCycle: 'Perene',
//     forageProduction: { minTonMsHaYear: 15, maxTonMsHaYear: 20 },
//     indicators: {
//       soilFertility: 20,
//       digestibility: 20,
//       palatability: 20,
//       droughtTolerance: 10,
//       coldTolerance: 20,
//       spittlebugTolerance: 20,
//     },
//   },
// };
