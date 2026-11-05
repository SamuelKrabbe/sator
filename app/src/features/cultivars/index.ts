// Componentes lazy ficam fora deste barrel: código eager o importa, então um re-export
// os devolve ao chunk de entrada e a divisão não gera chunk.
export * from './api';
export * from './context';
export * from './storage';
export * from './types';
