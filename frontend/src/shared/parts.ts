/** Short parts that end where a sentence or line ends, so the first can start while the next is being made. */
export const parts = (text: string): string[] => text.trim().match(/[\s\S]{40,}?(?:[.!?”:](?=\s)|\n)\s*|[\s\S]+$/g) ?? []
