// Uploaded artwork is fixed ink that cannot be recoloured, so the plate behind a
// logo is chosen per entity rather than per theme. Staff pick it in admin/, where
// the contrast is measured; here it is only read.
export type LogoPlate = 'light' | 'dark'

export function logoPlateBg(plate: string | undefined): string {
  return plate === 'dark' ? 'logoPlateDark' : 'logoPlate'
}
