// jsdom's Blob has no text(); FileReader is what it does ship.
export function textOf(blob: Blob | null | undefined): Promise<string | undefined> {
    if (!blob) return Promise.resolve(undefined)
    return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = () => reject(reader.error)
        reader.readAsText(blob)
    })
}
