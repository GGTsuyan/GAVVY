import { development } from './development.js'
import { film } from './film.js'

export const projectOf = (slug) => development.find((p) => p.slug === slug) ?? null
export const filmOf = (slug) => film.find((f) => f.slug === slug) ?? null
export const after = (project) => development[(development.indexOf(project) + 1) % development.length]
