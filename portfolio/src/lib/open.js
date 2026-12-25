import { createContext, useContext } from 'react'

export const OpenContext = createContext(() => {})
export const useOpen = () => useContext(OpenContext) // open(slug, element it grows out of)

export const GoContext = createContext(() => {})
// For links between the pages: <a {...link('film')}>. `frame` returns the picture that turns into the next page's frame.
export function useLink() {
  const go = useContext(GoContext)
  return (page, frame) => ({
    href: `/${page}`,
    onClick: (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      go(page, frame?.())
    },
  })
}
