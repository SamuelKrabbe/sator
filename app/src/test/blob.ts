// O Blob do jsdom não tem text(); o FileReader ele tem.
export function textOf(blob: Blob | null | undefined): Promise<string | undefined> {
    if (!blob) return Promise.resolve(undefined)
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blob)
    })
}
