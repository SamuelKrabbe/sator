// Artwork is fixed ink, so the plate is chosen per entity, not per theme: staff pick
// it in admin/, where the contrast is measured; here it is only read.
export type LogoPlate = 'light' | 'dark'

export function logoPlateBg(plate: string | undefined): string {
  return plate === 'dark' ? 'logoPlateDark' : 'logoPlate'
}
