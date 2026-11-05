// A arte é tinta fixa, então a placa é escolhida por entidade, não por tema: a equipe a
// escolhe em admin/, onde o contraste é medido; aqui só é lida.
export type LogoPlate = 'light' | 'dark'

export function logoPlateBg(plate: string | undefined): string {
  return plate === 'dark' ? 'logoPlateDark' : 'logoPlate'
}
